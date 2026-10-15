import type { RoadmapSource } from '../../../packages/types/src/roadmap.js';
export const ENRICHMENT_PART2_SOURCES: RoadmapSource[] = [
  {
    "id": "enrich.docker.build",
    "title": "Build context",
    "publisher": "Docker Docs",
    "url": "https://docs.docker.com/build/concepts/context/",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Defines what enters a build and how context boundaries affect COPY and secret exposure.",
    "language": "en"
  },
  {
    "id": "enrich.docker.multistage",
    "title": "Multi-stage builds",
    "publisher": "Docker Docs",
    "url": "https://docs.docker.com/build/building/multi-stage/",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Explains copying selected artifacts between build stages and separating build tools from runtime.",
    "language": "en"
  },
  {
    "id": "enrich.docker.volumes",
    "title": "Volumes",
    "publisher": "Docker Docs",
    "url": "https://docs.docker.com/engine/storage/volumes/",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Documents persistent data managed separately from a container writable layer.",
    "language": "en"
  },
  {
    "id": "enrich.docker.run",
    "title": "Running containers",
    "publisher": "Docker Docs",
    "url": "https://docs.docker.com/engine/containers/run/",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Documents runtime options including port publishing, users, environment and resource constraints.",
    "language": "en"
  },
  {
    "id": "enrich.compose.startup-order",
    "title": "Control startup and shutdown order in Compose",
    "publisher": "Docker Docs",
    "url": "https://docs.docker.com/compose/how-tos/startup-order/",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Documents healthcheck and depends_on conditions for startup readiness, including the limited scope of startup ordering.",
    "language": "en"
  },
  {
    "id": "enrich.load-balancing.nginx",
    "title": "Using nginx as an HTTP load balancer",
    "publisher": "NGINX Documentation",
    "url": "https://nginx.org/en/docs/http/load_balancing.html",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Documents upstream balancing and the round-robin, least-connections and IP-hash methods.",
    "language": "en"
  },
  {
    "id": "enrich.load-balancing.aws",
    "title": "How Elastic Load Balancing works",
    "publisher": "Amazon Web Services Documentation",
    "url": "https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Explains load balancer listeners, routing, target groups and health checks across load balancing layers.",
    "language": "en"
  },
  {
    "id": "enrich.cdn.cloudflare-cache",
    "title": "Cache-Control",
    "publisher": "Cloudflare Documentation",
    "url": "https://developers.cloudflare.com/cache/concepts/cache-control/",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Explains HTTP cache directives, edge behavior and how origin response headers inform cache decisions.",
    "language": "en"
  },
  {
    "id": "enrich.cdn.cloudflare-purge",
    "title": "Purge cache",
    "publisher": "Cloudflare Documentation",
    "url": "https://developers.cloudflare.com/cache/how-to/purge-cache/",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Documents cache purge options and their operational scope for invalidation workflows.",
    "language": "en"
  },
  {
    "id": "enrich.linux.ufw",
    "title": "Firewall",
    "publisher": "Ubuntu Documentation",
    "url": "https://documentation.ubuntu.com/server/how-to/security/firewalls/",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Documents UFW firewall defaults, rules, and safe administration on Ubuntu Server.",
    "language": "en"
  },
  {
    "id": "enrich.k8s.networking",
    "title": "Cluster Networking",
    "publisher": "Kubernetes Documentation",
    "url": "https://kubernetes.io/docs/concepts/cluster-administration/networking/",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Defines cluster networking requirements and the CNI plugin role in Pod networking.",
    "language": "en"
  },
  {
    "id": "enrich.java.concurrent",
    "title": "java.util.concurrent package summary",
    "publisher": "Oracle Java SE 25 API",
    "url": "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/package-summary.html",
    "version": "Java SE 25 API",
    "accessedAt": "2026-10-14",
    "useBasis": "Defines concurrency abstractions and memory-consistency effects including happens-before guarantees.",
    "language": "en"
  },
  {
    "id": "enrich.java.executor",
    "title": "ExecutorService",
    "publisher": "Oracle Java SE 25 API",
    "url": "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/ExecutorService.html",
    "version": "Java SE 25 API",
    "accessedAt": "2026-10-14",
    "useBasis": "Documents task submission, result handling and orderly executor shutdown.",
    "language": "en"
  },
  {
    "id": "enrich.java.collections",
    "title": "Object methods: equals and hashCode",
    "publisher": "Oracle Java SE 25 API",
    "url": "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Object.html",
    "version": "Java SE 25 API",
    "accessedAt": "2026-10-14",
    "useBasis": "Documents equality and hash code contracts used by hash-based collections.",
    "language": "en"
  },
  {
    "id": "enrich.javascript.promise",
    "title": "Using promises",
    "publisher": "MDN Web Docs",
    "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Explains promise composition, rejection handling and scheduling examples.",
    "language": "en"
  },
  {
    "id": "enrich.javascript.async",
    "title": "async function",
    "publisher": "MDN Web Docs",
    "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Documents async return values, await behavior and concurrent promise composition.",
    "language": "en"
  },
  {
    "id": "enrich.git.reset",
    "title": "Reset Demystified",
    "publisher": "Git",
    "url": "https://git-scm.com/book/en/v2/Git-Tools-Reset-Demystified",
    "version": "Pro Git 2nd edition",
    "accessedAt": "2026-10-14",
    "useBasis": "Explains reset effects on refs, index and working tree for recovery decisions.",
    "language": "en"
  },
  {
    "id": "enrich.git.reflog",
    "title": "git-reflog",
    "publisher": "Git",
    "url": "https://git-scm.com/docs/git-reflog",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Documents local reference history and recovery of recently moved branch tips.",
    "language": "en"
  },
  {
    "id": "enrich.github.actions.workflow",
    "title": "Understanding GitHub Actions",
    "publisher": "GitHub Documentation",
    "url": "https://docs.github.com/en/actions/about-github-actions/understanding-github-actions",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Defines workflow triggers, jobs, steps, runners and their relationship to repository events.",
    "language": "en"
  },
  {
    "id": "enrich.http.semantics",
    "title": "HTTP Semantics",
    "publisher": "IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc9110",
    "version": "RFC 9110",
    "accessedAt": "2026-10-14",
    "useBasis": "Normative semantics for methods, status codes, representations and conditional requests.",
    "language": "en"
  },
  {
    "id": "enrich.k8s.probes",
    "title": "Liveness, Readiness, and Startup Probes",
    "publisher": "Kubernetes Documentation",
    "url": "https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Distinguishes probe effects and documents startup probe interaction with other probes.",
    "language": "en"
  },
  {
    "id": "enrich.k8s.resources",
    "title": "Resource Management for Pods and Containers",
    "publisher": "Kubernetes Documentation",
    "url": "https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Documents scheduling requests, container limits and resource pressure behavior.",
    "language": "en"
  },
  {
    "id": "enrich.k8s.service",
    "title": "Service",
    "publisher": "Kubernetes Documentation",
    "url": "https://kubernetes.io/docs/concepts/services-networking/service/",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Explains stable service discovery and routing to selected Pods.",
    "language": "en"
  },
  {
    "id": "enrich.linux.systemd",
    "title": "systemd.service",
    "publisher": "systemd project / Arch Linux manual pages",
    "url": "https://man.archlinux.org/man/systemd.service.5.en",
    "version": "Distribution-packaged manual inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Upstream service-unit manual packaged by Arch Linux; process types and restart policy. Check installed systemd/distro version before using individual directives.",
    "language": "en"
  },
  {
    "id": "enrich.django.querysets",
    "title": "QuerySets are lazy",
    "publisher": "Django Documentation",
    "url": "https://docs.djangoproject.com/en/5.2/topics/db/queries/#querysets-are-lazy",
    "version": "Django 5.2 documentation",
    "accessedAt": "2026-10-14",
    "useBasis": "Describes evaluation triggers and deferred execution of QuerySet operations.",
    "language": "en"
  },
  {
    "id": "enrich.playwright.locators",
    "title": "Locators",
    "publisher": "Playwright Documentation",
    "url": "https://playwright.dev/docs/locators",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Documents auto-waiting and resilient user-facing locator strategies.",
    "language": "en"
  },
  {
    "id": "enrich.kafka.delivery",
    "title": "Message Delivery Semantics",
    "publisher": "Apache Kafka Documentation",
    "url": "https://kafka.apache.org/documentation/#semantics",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Explains producer, consumer and transactional delivery guarantees and their boundaries.",
    "language": "en"
  },
  {
    "id": "enrich.golang.memory",
    "title": "The Go Memory Model",
    "publisher": "The Go Authors",
    "url": "https://go.dev/ref/mem",
    "version": "Living specification inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Defines synchronization relations and visibility guarantees for Go programs.",
    "language": "en"
  },
  {
    "id": "enrich.html.forms",
    "title": "Label",
    "publisher": "WHATWG HTML Living Standard",
    "url": "https://html.spec.whatwg.org/multipage/forms.html#the-label-element",
    "version": "Living standard inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Normative behavior for form labels and their labeled controls.",
    "language": "en"
  },
  {
    "id": "enrich.terraform.state",
    "title": "State",
    "publisher": "HashiCorp Terraform Documentation",
    "url": "https://developer.hashicorp.com/terraform/language/state",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Explains state purpose, shared state coordination and sensitivity considerations.",
    "language": "en"
  },
  {
    "id": "enrich.javascript.prototype",
    "title": "Inheritance and the prototype chain",
    "publisher": "MDN Web Docs",
    "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Inheritance_and_the_prototype_chain",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Official concept reference for independently authored Vietnamese knowledge and scenario explanations.",
    "language": "en"
  },
  {
    "id": "enrich.javascript.modules",
    "title": "JavaScript modules",
    "publisher": "MDN Web Docs",
    "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Official concept reference for independently authored Vietnamese knowledge and scenario explanations.",
    "language": "en"
  },
  {
    "id": "enrich.javascript.fetch",
    "title": "Using the Fetch API",
    "publisher": "MDN Web Docs",
    "url": "https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch",
    "version": "Living documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Official concept reference for independently authored Vietnamese knowledge and scenario explanations.",
    "language": "en"
  },
  {
    "id": "enrich.more.docker.build",
    "title": "Building best practices",
    "publisher": "Docker",
    "url": "https://docs.docker.com/build/building/best-practices/",
    "useBasis": "Base images, context, .dockerignore and update tradeoffs",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.django.models",
    "title": "Models",
    "publisher": "Django",
    "url": "https://docs.djangoproject.com/en/6.1/topics/db/models/",
    "useBasis": "Entity relationships and model fields",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.eda.outbox",
    "title": "Transactional outbox pattern",
    "publisher": "AWS Prescriptive Guidance",
    "url": "https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html",
    "useBasis": "Database intent atomicity and duplicate publisher delivery",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.django.migrations",
    "title": "Migrations",
    "publisher": "Django",
    "url": "https://docs.djangoproject.com/en/6.1/topics/migrations/",
    "useBasis": "Schema migrations, data migrations and deployment review",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.eda.cqrs",
    "title": "CQRS pattern",
    "publisher": "Microsoft Learn",
    "url": "https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs",
    "useBasis": "Read/write model separation and operational tradeoffs",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.eda.cdc",
    "title": "Debezium architecture",
    "publisher": "Debezium",
    "url": "https://debezium.io/documentation/reference/stable/architecture.html",
    "useBasis": "Log-based CDC and connector/offset recovery",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.eda.dlq",
    "title": "Amazon SQS dead-letter queues",
    "publisher": "Amazon Web Services",
    "url": "https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html",
    "useBasis": "Bounded retries and dead-letter recovery as an implementation example",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.go.channels",
    "title": "Channels",
    "publisher": "Go",
    "url": "https://go.dev/tour/concurrency/2",
    "useBasis": "Channel synchronization and buffering",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.go.methods",
    "title": "Methods and interfaces",
    "publisher": "Go",
    "url": "https://go.dev/tour/methods/1",
    "useBasis": "Method receiver value versus pointer",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.go.sync",
    "title": "Package sync",
    "publisher": "Go",
    "url": "https://pkg.go.dev/sync",
    "useBasis": "WaitGroup and Mutex coordination",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.go.http",
    "title": "Package net/http",
    "publisher": "Go",
    "url": "https://pkg.go.dev/net/http",
    "useBasis": "HTTP server/client lifecycle and timeout",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.go.json",
    "title": "Package encoding/json",
    "publisher": "Go",
    "url": "https://pkg.go.dev/encoding/json",
    "useBasis": "Streaming JSON decoder and data contract",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.html.aria",
    "title": "Using ARIA",
    "publisher": "MDN Web Docs",
    "url": "https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA",
    "useBasis": "Native semantics before ARIA, roles and accessible states",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.html.validation",
    "title": "Client-side form validation",
    "publisher": "MDN Web Docs",
    "url": "https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Form_validation",
    "useBasis": "Constraint validation, errors and server validation boundary",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.fastapi.async",
    "title": "Concurrency and async / await",
    "publisher": "FastAPI",
    "url": "https://fastapi.tiangolo.com/async/",
    "useBasis": "Blocking I/O, async handlers and threadpool distinction",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.kafka.design",
    "title": "Kafka design",
    "publisher": "Apache Kafka",
    "url": "https://kafka.apache.org/41/design/design/",
    "useBasis": "Log persistence, producer durability, consumers and delivery semantics",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.http.caching",
    "title": "RFC 9111 HTTP Caching",
    "publisher": "IETF RFC Editor",
    "url": "https://www.rfc-editor.org/rfc/rfc9111.html",
    "useBasis": "Cache-Control, validators, private/shared cache semantics",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.go.testing",
    "title": "Package testing",
    "publisher": "Go",
    "url": "https://pkg.go.dev/testing",
    "useBasis": "Table tests, benchmarks and allocation metrics",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.fastapi.yield",
    "title": "Dependencies with yield",
    "publisher": "FastAPI",
    "url": "https://fastapi.tiangolo.com/tutorial/dependencies/dependencies-with-yield/",
    "useBasis": "Request/function-scoped lifetime and cleanup",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.playwright.pom",
    "title": "Page object models",
    "publisher": "Playwright",
    "url": "https://playwright.dev/docs/pom",
    "useBasis": "Reusable locator/action boundary",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.playwright.network",
    "title": "Network",
    "publisher": "Playwright",
    "url": "https://playwright.dev/docs/network",
    "useBasis": "Route mocking limitations and real integration checks",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.pydantic.strict",
    "title": "Strict mode",
    "publisher": "Pydantic",
    "url": "https://pydantic.dev/docs/validation/latest/concepts/strict_mode/",
    "useBasis": "Coercion versus strict validation",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.k8s.dns",
    "title": "DNS for Services and Pods",
    "publisher": "Kubernetes",
    "url": "https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/",
    "useBasis": "Service DNS names and resolver diagnostics",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.system.cap",
    "title": "Brewer’s CAP Theorem",
    "publisher": "Seth Gilbert and Nancy Lynch; MIT CSAIL",
    "url": "https://groups.csail.mit.edu/tds/papers/Gilbert/Brewer2.pdf",
    "useBasis": "Original formal meaning of consistency/availability during partition",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.system.reliability",
    "title": "Reliability Pillar",
    "publisher": "AWS Well-Architected",
    "url": "https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/welcome.html",
    "useBasis": "Failure domains, redundancy and recovery validation",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  },
  {
    "id": "enrich.more.system.pacelc",
    "title": "Problems with CAP",
    "publisher": "Daniel Abadi; DBMS Musings",
    "url": "https://dbmsmusings.blogspot.com/2010/04/problems-with-cap-and-yahoos-little.html",
    "useBasis": "Origin and explanation of PACELC latency/consistency tradeoffs",
    "version": "Documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "language": "en"
  }
];
