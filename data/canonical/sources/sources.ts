import type { RoadmapSource } from '../../../packages/types/src/roadmap.js';
export const CANDIDATE_SOURCES:RoadmapSource[]=[
  {
    "id": "backend.aws.idempotent-apis",
    "title": "Making retries safe with idempotent APIs",
    "publisher": "Amazon Builders’ Library",
    "url": "https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/",
    "version": "Living article inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct API design article for using a stable caller request identity to make retries safe across uncertain outcomes.",
    "language": "en"
  },
  {
    "id": "backend.aws.timeouts-retries",
    "title": "Timeouts, retries, and backoff with jitter",
    "publisher": "AWS Builder Center / Amazon Builders’ Library",
    "url": "https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter",
    "version": "Living article inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct operations article for bounded timeouts and retries that avoid adding load during a dependency failure.",
    "language": "en"
  },
  {
    "id": "backend.azure.cache-aside",
    "title": "Cache-Aside Pattern",
    "publisher": "Microsoft Learn, Azure Architecture Center",
    "url": "https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside",
    "version": "Living architecture pattern inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct pattern chapter for miss/load behavior, stale data, invalidation, and cache consistency trade-offs.",
    "language": "en"
  },
  {
    "id": "backend.azure.queue-leveling",
    "title": "Queue-Based Load Leveling Pattern",
    "publisher": "Microsoft Learn, Azure Architecture Center",
    "url": "https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling",
    "version": "Living architecture pattern inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct pattern chapter for separating request producers and worker processing with a queue.",
    "language": "en"
  },
  {
    "id": "backend.azure.retry",
    "title": "Retry Pattern",
    "publisher": "Microsoft Learn, Azure Architecture Center",
    "url": "https://learn.microsoft.com/en-us/azure/architecture/patterns/retry",
    "version": "Living architecture pattern inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct pattern chapter for retry classification, bounded strategies, idempotency, and transaction limits.",
    "language": "en"
  },
  {
    "id": "backend.github-actions.cache",
    "title": "Dependency caching reference",
    "publisher": "GitHub",
    "url": "https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching",
    "version": "Living documentation inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct security guidance supports independently authored Vietnamese explanations; application policy remains the resource owner responsibility.",
    "language": "en"
  },
  {
    "id": "backend.github-actions.secrets",
    "title": "Using secrets in GitHub Actions",
    "publisher": "GitHub Docs",
    "url": "https://docs.github.com/en/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions",
    "version": "Living GitHub Actions documentation inspected 2026-10-10",
    "accessedAt": "2026-10-10",
    "useBasis": "Direct platform guidance for handling credentials in GitHub Actions. Use it to illustrate one CI platform; general secret-management principles remain independently authored.",
    "language": "en"
  },
  {
    "id": "backend.mdn.cookies",
    "title": "Using HTTP cookies",
    "publisher": "Mozilla",
    "url": "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies",
    "version": "Living documentation inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct security guidance supports independently authored Vietnamese explanations; application policy remains the resource owner responsibility.",
    "language": "en"
  },
  {
    "id": "backend.otel.observability-primer",
    "title": "Observability primer",
    "publisher": "OpenTelemetry",
    "url": "https://opentelemetry.io/docs/concepts/observability-primer/",
    "version": "Living OpenTelemetry concepts documentation inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct concepts guide for what metrics, logs, and traces reveal and how distributed traces connect service spans.",
    "language": "en"
  },
  {
    "id": "backend.owasp.authorization",
    "title": "Authorization Cheat Sheet",
    "publisher": "OWASP",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html",
    "version": "Living documentation inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct security guidance supports independently authored Vietnamese explanations; application policy remains the resource owner responsibility.",
    "language": "en"
  },
  {
    "id": "backend.owasp.logging",
    "title": "Logging Cheat Sheet",
    "publisher": "OWASP Cheat Sheet Series",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html",
    "version": "Living cheat sheet inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Security reference for selecting log events and excluding or protecting sensitive values.",
    "language": "en"
  },
  {
    "id": "backend.owasp.rest-security",
    "title": "REST Security Cheat Sheet",
    "publisher": "OWASP",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html",
    "version": "Living documentation inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct security guidance supports independently authored Vietnamese explanations; application policy remains the resource owner responsibility.",
    "language": "en"
  },
  {
    "id": "backend.owasp.session-management",
    "title": "Session Management Cheat Sheet",
    "publisher": "OWASP",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html",
    "version": "Living documentation inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct security guidance supports independently authored Vietnamese explanations; application policy remains the resource owner responsibility.",
    "language": "en"
  },
  {
    "id": "backend.postgresql18.logging",
    "title": "PostgreSQL 18: Error Reporting and Logging",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/runtime-config-logging.html",
    "version": "PostgreSQL 18 documentation",
    "accessedAt": "2026-10-10",
    "useBasis": "Database-specific reference for configuring and interpreting server logging; it supplements service-level structured logs and metrics.",
    "language": "en"
  },
  {
    "id": "backend.rabbitmq.4_3.confirms",
    "title": "Consumer Acknowledgements and Publisher Confirms",
    "publisher": "RabbitMQ Documentation",
    "url": "https://www.rabbitmq.com/docs/confirms",
    "version": "Living RabbitMQ documentation inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Official consumer acknowledgements and publisher confirms reference; independently authored Vietnamese synthesis. Current documentation replaces unavailable /docs/4.3/confirms without promising exactly-once side effects.",
    "language": "en"
  },
  {
    "id": "backend.rabbitmq.confirms.4_3",
    "title": "Consumer Acknowledgements and Publisher Confirms",
    "publisher": "RabbitMQ Documentation",
    "url": "https://www.rabbitmq.com/docs/confirms",
    "version": "RabbitMQ 4.3 documentation, inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Version-pinned broker reference for distinguishing consumer delivery acknowledgements from publisher confirms.",
    "language": "en"
  },
  {
    "id": "backend.rabbitmq.dlx.4_3",
    "title": "Dead Letter Exchanges",
    "publisher": "RabbitMQ Documentation",
    "url": "https://www.rabbitmq.com/docs/dlx",
    "version": "RabbitMQ 4.3 documentation, inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Version-pinned broker reference for the RabbitMQ conditions and routing behavior that dead-letter a message.",
    "language": "en"
  },
  {
    "id": "backend.rabbitmq.work-queues",
    "title": "Work Queues",
    "publisher": "RabbitMQ Tutorials",
    "url": "https://www.rabbitmq.com/tutorials/tutorial-two-python",
    "version": "Living Python/Pika tutorial inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct tutorial for offloading time-consuming work and observing worker acknowledgment and redelivery behavior.",
    "language": "en"
  },
  {
    "id": "backend.redis.cache-aside",
    "title": "Cache-Aside Pattern",
    "publisher": "Microsoft Learn, Azure Architecture Center",
    "url": "https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside",
    "version": "Living architecture pattern inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Official general cache-aside chapter replaces unavailable Redis implementation page; supports miss/load/invalidation reasoning, does not assert Redis-specific implementation guarantees.",
    "language": "en"
  },
  {
    "id": "backend.sre.cascading-failures",
    "title": "Addressing Cascading Failures",
    "publisher": "Google, Site Reliability Engineering book",
    "url": "https://sre.google/sre-book/addressing-cascading-failures/",
    "version": "Google SRE book web edition, chapter 22; inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct chapter on how resource exhaustion and overload can turn a partial dependency failure into a wider outage.",
    "language": "en"
  },
  {
    "id": "backend.sre.monitoring",
    "title": "Monitoring Distributed Systems",
    "publisher": "Google, Site Reliability Engineering book",
    "url": "https://sre.google/sre-book/monitoring-distributed-systems/",
    "version": "Google SRE book web edition, chapter 6; inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct chapter for service-level monitoring signals and performance diagnosis using latency distributions.",
    "language": "en"
  },
  {
    "id": "backend.sre.overload",
    "title": "Handling Overload",
    "publisher": "Google, Site Reliability Engineering book",
    "url": "https://sre.google/sre-book/handling-overload/",
    "version": "Google SRE book web edition, chapter 21; inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct SRE chapter for deciding whether an overloaded dependency should be retried or shed.",
    "language": "en"
  },
  {
    "id": "git.pro.branching-merging",
    "title": "Basic Branching and Merging :: Pro Git",
    "publisher": "Pro Git / Git project",
    "url": "https://git-scm.com/book/en/v2/Git-Branching-Basic-Branching-and-Merging",
    "version": "Pro Git second edition (2014)",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct guided chapter for branch creation, integration, and merge conflict mechanics.",
    "language": "en"
  },
  {
    "id": "git.pro.rebase",
    "title": "Pro Git: Rebasing",
    "publisher": "Scott Chacon and Ben Straub; published by Apress / Git project",
    "url": "https://git-scm.com/book/en/v2/Git-Branching-Rebasing",
    "version": "Pro Git second edition (2014)",
    "accessedAt": "2026-10-10",
    "useBasis": "Free concept tutorial for rebase behavior and the risk of rewriting published/shared history.",
    "language": "en"
  },
  {
    "id": "git.pro.recording-changes",
    "title": "Recording Changes to the Repository :: Pro Git",
    "publisher": "Pro Git / Git project",
    "url": "https://git-scm.com/book/en/v2/Git-Basics-Recording-Changes-to-the-Repository",
    "version": "Pro Git second edition (2014)",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct guided chapter for the working tree, staging area, and commit workflow.",
    "language": "en"
  },
  {
    "id": "git.pro.rerere",
    "title": "Rerere :: Pro Git",
    "publisher": "Pro Git / Git project",
    "url": "https://git-scm.com/book/en/v2/Git-Tools-Rerere",
    "version": "Pro Git second edition (2014)",
    "accessedAt": "2026-10-11",
    "useBasis": "Advanced supplemental reference for reusing a previously recorded conflict resolution after first understanding the conflict and validating the result.",
    "language": "en"
  },
  {
    "id": "git.pro.reset-demystified",
    "title": "Reset Demystified :: Pro Git",
    "publisher": "Pro Git / Git project",
    "url": "https://git-scm.com/book/en/v2/Git-Tools-Reset-Demystified",
    "version": "Pro Git second edition (2014)",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct explanation of reset’s three-tree effects, suitable for recovery reasoning when paired with a safe rescue branch exercise.",
    "language": "en"
  },
  {
    "id": "git.pro.revision-selection",
    "title": "Revision Selection :: Pro Git",
    "publisher": "Pro Git / Git project",
    "url": "https://git-scm.com/book/en/v2/Git-Tools-Revision-Selection",
    "version": "Pro Git second edition (2014)",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct guide to identifying commits and selecting history positions before creating a recovery branch or comparing states.",
    "language": "en"
  },
  {
    "id": "git.pro.rewriting-history",
    "title": "Rewriting History :: Pro Git",
    "publisher": "Pro Git / Git project",
    "url": "https://git-scm.com/book/en/v2/Git-Tools-Rewriting-History",
    "version": "Pro Git second edition (2014)",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct explanation of rewriting local commit sequences and the changed commit identities this creates.",
    "language": "en"
  },
  {
    "id": "git.project.tagging",
    "title": "Tagging :: Pro Git",
    "publisher": "Pro Git / Git project",
    "url": "https://git-scm.com/book/en/v2/Git-Basics-Tagging",
    "version": "Pro Git second edition (2014)",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct guided chapter explaining tag refs and the distinction between lightweight and annotated release tags.",
    "language": "en"
  },
  {
    "id": "git.reflog.manual",
    "title": "git-reflog Documentation",
    "publisher": "Git Project",
    "url": "https://git-scm.com/docs/git-reflog",
    "version": "Git manual last update identified as 2.51.1",
    "accessedAt": "2026-10-10",
    "useBasis": "Current command reference for safe local Git recovery lessons.",
    "language": "en"
  },
  {
    "id": "github.ignoring-files",
    "title": "Ignoring files :: GitHub Docs",
    "publisher": "GitHub Docs",
    "url": "https://docs.github.com/en/get-started/git-basics/ignoring-files",
    "version": "Living GitHub product documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct explanation of configuring ignored files for a repository and a local environment.",
    "language": "en"
  },
  {
    "id": "github.pull_requests",
    "title": "Pull requests documentation",
    "publisher": "GitHub Docs",
    "url": "https://docs.github.com/en/pull-requests",
    "version": "living product documentation",
    "accessedAt": "2026-10-10",
    "useBasis": "Platform-specific guide for GitHub collaboration workflow; pair with Git Project docs for version-control semantics.",
    "language": "en"
  },
  {
    "id": "github.pull-requests.about",
    "title": "About pull requests :: GitHub Docs",
    "publisher": "GitHub Docs",
    "url": "https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/about-pull-requests",
    "version": "Living GitHub product documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct platform guide for the GitHub pull request workflow, kept separate from Git’s branch and commit semantics.",
    "language": "en"
  },
  {
    "id": "github.removing-sensitive-data",
    "title": "Removing sensitive data from a repository :: GitHub Docs",
    "publisher": "GitHub Docs",
    "url": "https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository",
    "version": "Living GitHub product documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct response guide for a sensitive file already committed; supports the required rotate/revoke-first and coordinate-after-history-rewrite guidance.",
    "language": "en"
  },
  {
    "id": "java.dev.basics",
    "title": "Java Language Basics",
    "publisher": "Dev.java (Oracle)",
    "url": "https://dev.java/learn/language/constructs/basics/",
    "version": "living tutorial; target Java release not stated on inspected page",
    "accessedAt": "2026-10-10",
    "useBasis": "Direct beginner tutorial for introductory Java syntax and control flow.",
    "language": "en"
  },
  {
    "id": "java.gradle.getting_started",
    "title": "Getting Started with Gradle",
    "publisher": "Gradle",
    "url": "https://docs.gradle.org/current/userguide/getting_started.html",
    "version": "current documentation at access date; page is rolling",
    "accessedAt": "2026-10-10",
    "useBasis": "Direct introduction for the alternative Gradle build tool.",
    "language": "en"
  },
  {
    "id": "java.junit.6_1_3",
    "title": "JUnit 6.1.3 User Guide",
    "publisher": "JUnit Team",
    "url": "https://docs.junit.org/6.1.3/user-guide/",
    "version": "JUnit 6.1.3",
    "accessedAt": "2026-10-10",
    "useBasis": "Direct documentation for Java test examples pinned to JUnit 6.1.3.",
    "language": "en"
  },
  {
    "id": "java.maven.five_minutes",
    "title": "Maven in 5 Minutes",
    "publisher": "Apache Maven Project",
    "url": "https://maven.apache.org/guides/getting-started/maven-in-five-minutes.html",
    "version": "living guide; version not pinned on inspected page",
    "accessedAt": "2026-10-10",
    "useBasis": "Direct quickstart for a basic Maven project and build lifecycle.",
    "language": "en"
  },
  {
    "id": "java.oracle.concurrent25",
    "title": "java.util.concurrent Package (Java SE 25)",
    "publisher": "Oracle",
    "url": "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/package-summary.html",
    "version": "Java SE 25 API",
    "accessedAt": "2026-10-10",
    "useBasis": "Pinned technical reference for Java concurrency APIs.",
    "language": "en"
  },
  {
    "id": "java.oracle.jdk25.diagnostic-tools",
    "title": "JDK 25 Diagnostic Tools",
    "publisher": "Oracle",
    "url": "https://docs.oracle.com/en/java/javase/25/troubleshoot/diagnostic-tools.html",
    "version": "JDK 25 troubleshooting guide",
    "accessedAt": "2026-10-11",
    "useBasis": "Version-pinned operational reference for selecting the current jcmd utility and understanding which diagnostic evidence its commands can collect.",
    "language": "en"
  },
  {
    "id": "java.oracle.jdk25.jcmd",
    "title": "The jcmd Command",
    "publisher": "Oracle",
    "url": "https://docs.oracle.com/en/java/javase/25/docs/specs/man/jcmd.html",
    "version": "Java SE 25 & JDK 25 command reference",
    "accessedAt": "2026-10-11",
    "useBasis": "Exact command reference supporting bounded Java process observations; pair with the JDK 25 diagnostic-tools overview.",
    "language": "en"
  },
  {
    "id": "java.oracle.jls25",
    "title": "The Java Language Specification, Java SE 25 Edition",
    "publisher": "Oracle",
    "url": "https://docs.oracle.com/javase/specs/jls/se25/html/index.html",
    "version": "Java SE 25",
    "accessedAt": "2026-10-10",
    "useBasis": "Primary technical reference for Java SE 25 language semantics; validate precise claims, not introductory lesson suitability.",
    "language": "en"
  },
  {
    "id": "java.oracle.jls25.classes",
    "title": "Chapter 8. Classes :: Java Language Specification, Java SE 25",
    "publisher": "Oracle",
    "url": "https://docs.oracle.com/javase/specs/jls/se25/html/jls-8.html",
    "version": "Java Language Specification, Java SE 25 Edition",
    "accessedAt": "2026-10-11",
    "useBasis": "Normative Java SE 25 chapter for exact class, member, constructor and inheritance semantics; use to validate bounded claims, not as beginner instruction.",
    "language": "en"
  },
  {
    "id": "java.oracle.jls25.threads",
    "title": "The Java Language Specification, Java SE 25: Threads and Locks",
    "publisher": "Oracle",
    "url": "https://docs.oracle.com/javase/specs/jls/se25/html/jls-17.html",
    "version": "Java SE 25, JLS Chapter 17",
    "accessedAt": "2026-10-10",
    "useBasis": "Primary version-pinned reference for Java Memory Model claims. The Vietnamese explanation and examples are authored independently.",
    "language": "en"
  },
  {
    "id": "java.oracle.nio25",
    "title": "java.nio.file (Java SE 25 & JDK 25)",
    "publisher": "Oracle",
    "url": "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/nio/file/package-summary.html",
    "version": "Java SE 25 & JDK 25 API",
    "accessedAt": "2026-10-11",
    "useBasis": "Version-pinned API reference for the Java file API; selected as an optional reference for file/path operations and resource lifecycle, not as a progressive I/O lesson.",
    "language": "en"
  },
  {
    "id": "java.oracle.stream25",
    "title": "java.util.stream (Java SE 25 & JDK 25)",
    "publisher": "Oracle",
    "url": "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/package-summary.html",
    "version": "Java SE 25 & JDK 25 API",
    "accessedAt": "2026-10-11",
    "useBasis": "Version-pinned API guide for Stream operations, laziness, non-interference and side-effect constraints; optional reference paired with authored examples.",
    "language": "en"
  },
  {
    "id": "java.oracle.tutorial.collections",
    "title": "Introduction to Collections",
    "publisher": "Oracle Java Tutorials",
    "url": "https://docs.oracle.com/javase/tutorial/collections/intro/index.html",
    "version": "Legacy Java Tutorials; accessed 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct introductory lesson for the purpose and benefits of the Java Collections Framework; pair with the Java SE 25 API reference for current exact API details.",
    "language": "en"
  },
  {
    "id": "java.oracle.tutorial.try-with-resources",
    "title": "The try-with-resources Statement",
    "publisher": "Oracle Java Tutorials",
    "url": "https://docs.oracle.com/javase/tutorial/essential/exceptions/tryResourceClose.html",
    "version": "Legacy Java Tutorials; accessed 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct guided lesson for closing AutoCloseable resources on both normal and exceptional paths.",
    "language": "en"
  },
  {
    "id": "java.oracle.util25",
    "title": "java.util Package (Java SE 25)",
    "publisher": "Oracle",
    "url": "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/package-summary.html",
    "version": "Java SE 25 API",
    "accessedAt": "2026-10-10",
    "useBasis": "Pinned API reference for Java collections vocabulary and behavior.",
    "language": "en"
  },
  {
    "id": "linux.ubuntu.systemd-service",
    "title": "systemd.service - Service unit configuration",
    "publisher": "systemd project / Arch Linux manual pages",
    "url": "https://man.archlinux.org/man/systemd.service.5.en",
    "version": "Distribution-packaged systemd manual inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Upstream service-unit manual packaged by Arch Linux, covering ExecStart, service types and restart behavior; Ubuntu source ID retained after unavailable mirror. Verify directives against installed systemd version and target distro.",
    "language": "en"
  },
  {
    "id": "network.book.ipv4",
    "title": "IP version 4",
    "publisher": "Loyola University Chicago, An Introduction to Computer Networks",
    "url": "https://intronetworks.cs.luc.edu/current2/html/ipv4.html",
    "version": "Desktop edition 2.0.11, chapter 9",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct textbook chapter with sections on forwarding, subnet examples, and network address translation.",
    "language": "en"
  },
  {
    "id": "network.book.ipv4-companions",
    "title": "IPv4 Companion Protocols",
    "publisher": "Loyola University Chicago, An Introduction to Computer Networks",
    "url": "https://intronetworks.cs.luc.edu/current2/html/ipv4companions.html",
    "version": "Desktop edition 2.0.11, chapter 10",
    "accessedAt": "2026-10-11",
    "useBasis": "Introductory chapter for the resolver path and bounded DNS diagnostics.",
    "language": "en"
  },
  {
    "id": "network.book.overview",
    "title": "An Overview of Networks",
    "publisher": "Loyola University Chicago, An Introduction to Computer Networks",
    "url": "https://intronetworks.cs.luc.edu/current2/html/intro.html",
    "version": "Desktop edition 2.0.11, chapter 1",
    "accessedAt": "2026-10-11",
    "useBasis": "Open university textbook chapter for an introductory request-path and layered-network model.",
    "language": "en"
  },
  {
    "id": "network.book.tcp",
    "title": "TCP Transport Basics",
    "publisher": "Loyola University Chicago, An Introduction to Computer Networks",
    "url": "https://intronetworks.cs.luc.edu/current2/html/tcpA.html",
    "version": "Desktop edition 2.0.11, chapter 17",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct chapter for TCP connections, endpoint ports, and connection-state observations.",
    "language": "en"
  },
  {
    "id": "network.book.udp",
    "title": "UDP Transport",
    "publisher": "Loyola University Chicago, An Introduction to Computer Networks",
    "url": "https://intronetworks.cs.luc.edu/current2/html/udp.html",
    "version": "Desktop edition 2.0.11, chapter 16",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct chapter for UDP transport behavior and its relation to IP addresses and application endpoints.",
    "language": "en"
  },
  {
    "id": "network.cloudflare.http2_http3_pending",
    "title": "RFC 9114: HTTP/3",
    "publisher": "IETF / RFC Editor",
    "url": "https://www.rfc-editor.org/rfc/rfc9114.html",
    "version": "Official reference inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "HTTP/3 over QUIC; compare HTTP semantics separately. Independently authored Vietnamese synthesis; replaces inaccessible destination while retaining stable source ID.",
    "language": "en"
  },
  {
    "id": "network.cloudflare.load_balancing_pending",
    "title": "Using nginx as HTTP load balancer",
    "publisher": "NGINX",
    "url": "https://nginx.org/en/docs/http/load_balancing.html",
    "version": "Official reference inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Concrete load balancing methods and session persistence; vendor example does not define all proxy implementations. Independently authored Vietnamese synthesis; replaces inaccessible destination while retaining stable source ID.",
    "language": "en"
  },
  {
    "id": "network.cloudflare.osi",
    "title": "What Is the OSI Model?",
    "publisher": "IBM",
    "url": "https://www.ibm.com/think/topics/osi-model",
    "version": "Official reference inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Conceptual OSI layer responsibilities, not an exact model of every deployed stack. Independently authored Vietnamese synthesis; replaces inaccessible destination while retaining stable source ID.",
    "language": "en"
  },
  {
    "id": "network.cloudflare.proxy_pending",
    "title": "Proxy servers and tunneling",
    "publisher": "MDN Web Docs",
    "url": "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Proxy_servers_and_tunneling",
    "version": "Official reference inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Forward and reverse proxy boundaries; original Cloudflare source blocked by bot challenge. Independently authored Vietnamese synthesis; replaces inaccessible destination while retaining stable source ID.",
    "language": "en"
  },
  {
    "id": "network.cloudflare.routing",
    "title": "Requirements for IP Version 4 Routers",
    "publisher": "IETF / RFC Editor",
    "url": "https://www.rfc-editor.org/rfc/rfc1812.html",
    "version": "Official reference inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "IPv4 router forwarding and longest-prefix routing requirements; not a modern routing-algorithm tutorial. Independently authored Vietnamese synthesis; replaces inaccessible destination while retaining stable source ID.",
    "language": "en"
  },
  {
    "id": "network.cloudflare.subnet",
    "title": "Classless Inter-domain Routing (CIDR): The Internet Address Assignment and Aggregation Plan",
    "publisher": "IETF / RFC Editor",
    "url": "https://www.rfc-editor.org/rfc/rfc4632.html",
    "version": "RFC 4632, inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Authoritative CIDR prefix/address aggregation reference replacing inaccessible Cloudflare candidate; stable source ID retained, publisher and URL accurately updated.",
    "language": "en"
  },
  {
    "id": "network.express.trust-proxy",
    "title": "Express behind proxies",
    "publisher": "OpenJS Foundation / Express.js",
    "url": "https://expressjs.com/en/guide/behind-proxies.html",
    "version": "Living Express guide inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Framework-specific example showing why forwarded client metadata is only trustworthy under a correctly configured proxy boundary.",
    "language": "en"
  },
  {
    "id": "network.ietf.rfc1034",
    "title": "RFC 1034: Domain Names - Concepts and Facilities",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc1034.html",
    "version": "RFC 1034 (1987)",
    "accessedAt": "2026-10-10",
    "useBasis": "Candidate primary DNS technical reference; not a beginner lesson.",
    "language": "en"
  },
  {
    "id": "network.ietf.rfc1035",
    "title": "RFC 1035: Domain Names - Implementation and Specification",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc1035.html",
    "version": "RFC 1035 (1987)",
    "accessedAt": "2026-10-10",
    "useBasis": "Candidate primary DNS protocol reference; not a beginner lesson.",
    "language": "en"
  },
  {
    "id": "network.ietf.rfc8446",
    "title": "RFC 8446: TLS 1.3",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc8446.html",
    "version": "RFC 8446 (2018)",
    "accessedAt": "2026-10-10",
    "useBasis": "Candidate primary TLS technical reference; not a beginner lesson.",
    "language": "en"
  },
  {
    "id": "network.ietf.rfc9293",
    "title": "RFC 9293: Transmission Control Protocol (TCP)",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc9293.html",
    "version": "RFC 9293 (2022)",
    "accessedAt": "2026-10-10",
    "useBasis": "Candidate primary TCP technical reference; not a beginner lesson.",
    "language": "en"
  },
  {
    "id": "network.mdnoverview",
    "title": "Overview of HTTP",
    "publisher": "MDN Web Docs",
    "url": "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview",
    "version": "living web documentation",
    "accessedAt": "2026-10-10",
    "useBasis": "Accessible direct overview for HTTP concepts; not sufficient for the entire Networking minimum.",
    "language": "en"
  },
  {
    "id": "network.mdnoverview.current",
    "title": "Overview of HTTP",
    "publisher": "MDN Web Docs",
    "url": "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview",
    "version": "Living documentation inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct introductory guide for HTTP messages, connection boundaries, and proxy roles.",
    "language": "en"
  },
  {
    "id": "network.mdntls.current",
    "title": "Transport Layer Security (TLS)",
    "publisher": "MDN Web Docs",
    "url": "https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Transport_Layer_Security",
    "version": "Living documentation inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct introductory guide for TLS connection setup, certificate-based server authentication, and HTTPS boundaries.",
    "language": "en"
  },
  {
    "id": "network.microsoft.test_connection_pending",
    "title": "Test-NetConnection documentation",
    "publisher": "Microsoft Learn",
    "url": "https://learn.microsoft.com/en-us/powershell/module/nettcpip/test-netconnection",
    "version": "current Windows PowerShell documentation",
    "accessedAt": "2026-10-10",
    "useBasis": "Candidate for an explicitly Windows-specific diagnostic exercise.",
    "language": "en"
  },
  {
    "id": "network.owasp.tls",
    "title": "Transport Layer Security Cheat Sheet",
    "publisher": "OWASP Cheat Sheet Series",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/Transport_Layer_Security_Cheat_Sheet.html",
    "version": "living cheat sheet",
    "accessedAt": "2026-10-10",
    "useBasis": "Candidate security guidance to pair with the TLS protocol standard.",
    "language": "en"
  },
  {
    "id": "network.owasp.tls.current",
    "title": "Transport Layer Security Cheat Sheet",
    "publisher": "OWASP Cheat Sheet Series",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/Transport_Layer_Security_Cheat_Sheet.html",
    "version": "Living cheat sheet inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Security deployment checklist for strong TLS configuration, certificate names, and using TLS consistently.",
    "language": "en"
  },
  {
    "id": "network.rfc1034",
    "title": "RFC 1034: Domain Names — Concepts and Facilities",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc1034.html",
    "version": "RFC 1034 (1987)",
    "accessedAt": "2026-10-11",
    "useBasis": "Primary DNS concepts reference for resolver and cache boundaries, paired with the direct university textbook chapter.",
    "language": "en"
  },
  {
    "id": "network.rfc1035",
    "title": "RFC 1035: Domain Names — Implementation and Specification",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc1035.html",
    "version": "RFC 1035 (1987)",
    "accessedAt": "2026-10-11",
    "useBasis": "Primary reference for DNS message and resolver details, including the defined cache-use section.",
    "language": "en"
  },
  {
    "id": "network.rfc1122",
    "title": "RFC 1122: Requirements for Internet Hosts — Communication Layers",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc1122.html",
    "version": "RFC 1122 (1989)",
    "accessedAt": "2026-10-11",
    "useBasis": "Normative reference for the link, IP, and transport responsibilities named in an Internet host stack.",
    "language": "en"
  },
  {
    "id": "network.rfc1812",
    "title": "RFC 1812: Requirements for IP Version 4 Routers",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc1812.html",
    "version": "RFC 1812 (1995)",
    "accessedAt": "2026-10-11",
    "useBasis": "Technical reference for router forwarding behavior, paired with the introductory IP forwarding chapter.",
    "language": "en"
  },
  {
    "id": "network.rfc3022",
    "title": "RFC 3022: Traditional IP Network Address Translator",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc3022.html",
    "version": "RFC 3022 (2001), Informational",
    "accessedAt": "2026-10-11",
    "useBasis": "Protocol reference for traditional address and TCP/UDP port translation; the textbook provides the introductory explanation.",
    "language": "en"
  },
  {
    "id": "network.rfc4632",
    "title": "RFC 4632: Classless Inter-domain Routing (CIDR)",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc4632.html",
    "version": "RFC 4632 (2006), Best Current Practice",
    "accessedAt": "2026-10-11",
    "useBasis": "Primary reference for CIDR prefix notation and address aggregation; the textbook supplies beginner subnet examples.",
    "language": "en"
  },
  {
    "id": "network.rfc768",
    "title": "RFC 768: User Datagram Protocol",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc768.html",
    "version": "RFC 768 (1980)",
    "accessedAt": "2026-10-11",
    "useBasis": "Primary reference for UDP datagram framing and transport endpoints.",
    "language": "en"
  },
  {
    "id": "network.rfc8446",
    "title": "RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc8446.html",
    "version": "RFC 8446 (2018)",
    "accessedAt": "2026-10-11",
    "useBasis": "Primary protocol reference for TLS 1.3 handshake and security properties, paired with the introductory MDN guide.",
    "language": "en"
  },
  {
    "id": "network.rfc9110",
    "title": "RFC 9110: HTTP Semantics",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc9110.html",
    "version": "RFC 9110 (2022)",
    "accessedAt": "2026-10-11",
    "useBasis": "Primary reference for methods and status semantics shared by HTTP versions.",
    "language": "en"
  },
  {
    "id": "network.rfc9110.pending",
    "title": "RFC 9110: HTTP Semantics",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc9110.html",
    "version": "RFC 9110 (2022)",
    "accessedAt": "2026-10-10",
    "useBasis": "Candidate primary HTTP semantics reference; not a beginner lesson.",
    "language": "en"
  },
  {
    "id": "network.rfc9112",
    "title": "RFC 9112: HTTP/1.1",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc9112.html",
    "version": "RFC 9112 (2022)",
    "accessedAt": "2026-10-11",
    "useBasis": "Version-specific protocol reference for HTTP/1.1 message framing and connection behavior.",
    "language": "en"
  },
  {
    "id": "network.rfc9113",
    "title": "RFC 9113: HTTP/2",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc9113.html",
    "version": "RFC 9113 (2022)",
    "accessedAt": "2026-10-11",
    "useBasis": "Version-specific protocol reference for HTTP/2 framing and its relationship to HTTP semantics.",
    "language": "en"
  },
  {
    "id": "network.rfc9114",
    "title": "RFC 9114: HTTP/3",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc9114.html",
    "version": "RFC 9114 (2022)",
    "accessedAt": "2026-10-11",
    "useBasis": "Version-specific reference for mapping HTTP semantics over QUIC.",
    "language": "en"
  },
  {
    "id": "network.rfc9293",
    "title": "RFC 9293: Transmission Control Protocol (TCP)",
    "publisher": "RFC Editor / IETF",
    "url": "https://www.rfc-editor.org/rfc/rfc9293.html",
    "version": "RFC 9293 (2022), STD 7",
    "accessedAt": "2026-10-11",
    "useBasis": "Current primary TCP specification for byte-stream and connection claims; paired with the textbook lesson.",
    "language": "en"
  },
  {
    "id": "network.sre.load-balancing-datacenter",
    "title": "Load Balancing in the Datacenter",
    "publisher": "Google, Site Reliability Engineering book",
    "url": "https://sre.google/sre-book/load-balancing-datacenter/",
    "version": "Google SRE book web edition, chapter 20; inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct chapter for backend health, task selection, and the limits of simple load-balancing policies.",
    "language": "en"
  },
  {
    "id": "network.sre.troubleshooting",
    "title": "Effective Troubleshooting",
    "publisher": "Google, Site Reliability Engineering book",
    "url": "https://sre.google/sre-book/effective-troubleshooting/",
    "version": "Google SRE book web edition, chapter 12; inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct chapter for a repeatable evidence-first diagnosis process across system boundaries.",
    "language": "en"
  },
  {
    "id": "owasp.rest_security",
    "title": "REST Security Cheat Sheet",
    "publisher": "OWASP Cheat Sheet Series",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html",
    "version": "living cheat sheet; no pinned revision on inspected page",
    "accessedAt": "2026-10-10",
    "useBasis": "Security checklist/reference for API endpoints; use with concrete threat/ownership scenarios and official framework docs.",
    "language": "en"
  },
  {
    "id": "postgresql.18.constraints",
    "title": "Constraints :: PostgreSQL 18",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/ddl-constraints.html",
    "version": "PostgreSQL 18 documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct chapter for relational integrity constraints and their database-enforced behavior.",
    "language": "en"
  },
  {
    "id": "postgresql.18.explain",
    "title": "Using EXPLAIN",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/using-explain.html",
    "version": "PostgreSQL 18.6 docs at inspection",
    "accessedAt": "2026-10-10",
    "useBasis": "Primary PostgreSQL reference for reading plans and discussing query-cost estimates.",
    "language": "en"
  },
  {
    "id": "postgresql.18.indexes",
    "title": "Chapter 11. Indexes :: PostgreSQL 18",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/indexes.html",
    "version": "PostgreSQL 18 documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct PostgreSQL 18 chapter for index behavior and available types; pair with EXPLAIN documentation and measured workload before recommending an index.",
    "language": "en"
  },
  {
    "id": "postgresql.18.isolation",
    "title": "Transaction Isolation",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/transaction-iso.html",
    "version": "PostgreSQL 18.6 docs at inspection",
    "accessedAt": "2026-10-10",
    "useBasis": "Primary PostgreSQL reference for isolation levels and PostgreSQL behavior.",
    "language": "en"
  },
  {
    "id": "postgresql.18.joins",
    "title": "PostgreSQL Tutorial: Joins Between Tables",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/tutorial-join.html",
    "version": "PostgreSQL 18.6 docs at inspection",
    "accessedAt": "2026-10-10",
    "useBasis": "Direct worked reference for SQL joins using PostgreSQL.",
    "language": "en"
  },
  {
    "id": "postgresql.18.tutorial",
    "title": "PostgreSQL 18 Tutorial",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/tutorial.html",
    "version": "PostgreSQL 18.6 docs at inspection",
    "accessedAt": "2026-10-10",
    "useBasis": "Direct database tutorial for selected PostgreSQL dialect; a useful worked foundation, not proof of cross-database portability.",
    "language": "en"
  },
  {
    "id": "postgresql.18.tutorial.aggregation",
    "title": "Aggregate Functions :: PostgreSQL 18 Tutorial",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/tutorial-agg.html",
    "version": "PostgreSQL 18 documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct tutorial chapter for grouped and aggregate query behavior.",
    "language": "en"
  },
  {
    "id": "postgresql.18.tutorial.select",
    "title": "Querying a Table :: PostgreSQL 18 Tutorial",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/tutorial-select.html",
    "version": "PostgreSQL 18 documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct worked SQL tutorial for reading and filtering relational rows in PostgreSQL.",
    "language": "en"
  },
  {
    "id": "postgresql.18.tutorial.windows",
    "title": "Window Functions :: PostgreSQL 18 Tutorial",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/tutorial-window.html",
    "version": "PostgreSQL 18 documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct worked chapter for window functions while preserving input row grain.",
    "language": "en"
  },
  {
    "id": "spring.boot.4_0_obsolete_candidate",
    "title": "Spring Boot Reference (4.0)",
    "publisher": "Spring",
    "url": "https://docs.spring.io/spring-boot/4.0/reference/",
    "version": "4.0 docs; page banner named 4.1.1 as latest stable at inspection",
    "accessedAt": "2026-10-10",
    "useBasis": "Retained only as a version-change note; do not hand to content author for Wave A after 4.1.1 became the pinned target.",
    "language": "en"
  },
  {
    "id": "spring.boot.4_1_reference",
    "title": "Spring Boot Reference 4.1.1",
    "publisher": "Spring",
    "url": "https://docs.spring.io/spring-boot/4.1.1/reference/",
    "version": "Spring Boot Stable 4.1.1 observed in page body on 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Official framework reference for exact Spring Boot 4.1.1 behavior and terminology; the request redirects to the current docs path, so the version banner was inspected in the rendered body.",
    "language": "en"
  },
  {
    "id": "spring.boot.4_1_reference_pending",
    "title": "Spring Boot Reference (4.1)",
    "publisher": "Spring",
    "url": "https://docs.spring.io/spring-boot/4.1/reference/",
    "version": "Spring Boot 4.1.1 target; page inspection pending",
    "accessedAt": "2026-10-10",
    "useBasis": "Candidate pinned framework reference for the offered Spring Boot scope.",
    "language": "en"
  },
  {
    "id": "spring.boot.4_1.actuator",
    "title": "Actuator Endpoints :: Spring Boot 4.1.1",
    "publisher": "Spring",
    "url": "https://docs.spring.io/spring-boot/4.1.1/reference/actuator/endpoints.html",
    "version": "Spring Boot Stable 4.1.1 observed in page body on 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Official reference for exposure and access control of Actuator endpoints, health indicators, and lifecycle probes.",
    "language": "en"
  },
  {
    "id": "spring.boot.4_1.mvc",
    "title": "Servlet Web Applications :: Spring Boot 4.1.1",
    "publisher": "Spring",
    "url": "https://docs.spring.io/spring-boot/4.1.1/reference/web/servlet.html",
    "version": "Spring Boot Stable 4.1.1 observed in page body on 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Official Spring Boot MVC reference; supports framework-specific request, message conversion, and error handling claims only.",
    "language": "en"
  },
  {
    "id": "spring.boot.4_1.packaging",
    "title": "Packaging Executable Archives :: Spring Boot 4.1.1",
    "publisher": "Spring",
    "url": "https://docs.spring.io/spring-boot/4.1.1/maven-plugin/packaging.html",
    "version": "Spring Boot Stable 4.1.1 observed in page body on 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Official Maven plugin reference for packaging an executable Spring Boot application and layered archive behavior.",
    "language": "en"
  },
  {
    "id": "spring.boot.4_1.security",
    "title": "Spring Security :: Spring Boot 4.1.1",
    "publisher": "Spring",
    "url": "https://docs.spring.io/spring-boot/4.1.1/reference/web/spring-security.html",
    "version": "Spring Boot Stable 4.1.1 observed in page body on 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Official Spring Boot integration reference for default web security and the supported security configuration path.",
    "language": "en"
  },
  {
    "id": "spring.boot.4_1.testing",
    "title": "Testing :: Spring Boot 4.1.1",
    "publisher": "Spring",
    "url": "https://docs.spring.io/spring-boot/4.1.1/reference/testing/index.html",
    "version": "Spring Boot Stable 4.1.1 observed in page body on 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Official framework reference for Spring-specific test support and context boundaries.",
    "language": "en"
  },
  {
    "id": "spring.data.jpa.transactions.4_1_1",
    "title": "Transactionality :: Spring Data JPA",
    "publisher": "Spring",
    "url": "https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html",
    "version": "Spring Data JPA 4.1.1",
    "accessedAt": "2026-10-10",
    "useBasis": "Official framework-specific supplement for transaction behavior; do not generalize it as all Spring Boot transaction behavior.",
    "language": "en"
  },
  {
    "id": "spring.framework.bean-validation",
    "title": "Java Bean Validation :: Spring Framework",
    "publisher": "Spring",
    "url": "https://docs.spring.io/spring-framework/reference/core/validation/beanvalidation.html",
    "version": "Spring Framework living reference, accessed 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct framework reference for validation annotations and validator integration used by Spring applications.",
    "language": "en"
  },
  {
    "id": "sql.flyway.migrations",
    "title": "Migrations :: Flyway Concepts",
    "publisher": "Redgate Flyway",
    "url": "https://documentation.red-gate.com/flyway/flyway-concepts/migrations",
    "version": "Page last updated 2025-09-17; published 2024-12-16",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct free documentation for an example migration tool and the role of ordered migration files/history; use alongside independently authored expand/contract and rollback explanations.",
    "language": "en"
  },
  {
    "id": "sql.gitlab.expand-contract",
    "title": "Avoiding downtime in migrations",
    "publisher": "GitLab",
    "url": "https://docs.gitlab.com/development/database/avoiding_downtime_in_migrations/",
    "version": "Living documentation inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct free migration/deployment guidance supports independently authored Vietnamese expand/contract explanations; the database platform and application still own compatibility and rollout safety.",
    "language": "en"
  },
  {
    "id": "sql.owasp.injection-prevention",
    "title": "SQL Injection Prevention Cheat Sheet",
    "publisher": "OWASP Cheat Sheet Series",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html",
    "version": "Living cheat sheet inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Direct security guidance for binding values and allow-listing dynamic identifiers; it supplements, rather than replaces, driver-specific prepared statement documentation.",
    "language": "en"
  },
  {
    "id": "sql.postgresql18.limit-offset",
    "title": "PostgreSQL 18: LIMIT and OFFSET",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/queries-limit.html",
    "version": "PostgreSQL 18 documentation",
    "accessedAt": "2026-10-10",
    "useBasis": "Dialect-specific reference for bounded result sets and offset paging. It supports illustrating why stable ordering matters, not a complete API pagination design.",
    "language": "en"
  },
  {
    "id": "sql.postgresql18.with",
    "title": "PostgreSQL 18: WITH Queries (Common Table Expressions)",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/queries-with.html",
    "version": "PostgreSQL 18 documentation",
    "accessedAt": "2026-10-10",
    "useBasis": "Dialect-specific technical reference for non-recursive and recursive common table expressions.",
    "language": "en"
  },
  {
    "id": "src.airflow",
    "title": "Apache Airflow: DAG Runs and Backfills",
    "publisher": "Apache Software Foundation",
    "url": "https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/dag-run.html",
    "version": "Stable documentation; checked 2026-10-10",
    "accessedAt": "2026-10-10",
    "useBasis": "Tài liệu đối chiếu điều phối pipeline và nạp bù có giới hạn. Khái niệm của NexEdu được biên soạn độc lập, không phụ thuộc nhà cung cấp.",
    "language": "en"
  },
  {
    "id": "src.aws_well",
    "title": "AWS Well-Architected Framework",
    "publisher": "Amazon Web Services",
    "url": "https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html",
    "version": "Living framework page; snapshot observed 2026-10-09",
    "accessedAt": "2026-10-09",
    "useBasis": "Đối chiếu đánh đổi kiến trúc cloud; nội dung NexEdu độc lập và không phụ thuộc nhà cung cấp, không sao chép câu chữ của AWS.",
    "language": "en"
  },
  {
    "id": "src.benchmark.roadmap-sh",
    "title": "Developer Roadmaps & Skill Guides",
    "publisher": "roadmap.sh Community",
    "url": "https://roadmap.sh/",
    "version": "Community Catalog 2026",
    "accessedAt": "2026-10-11",
    "useBasis": "Nguồn đối chiếu danh mục năng lực, chủ đề học tập và mối quan hệ giữa các kỹ năng trong ngành phát triển phần mềm.",
    "language": "en"
  },
  {
    "id": "src.dns-rfc1034",
    "title": "RFC 1034: Domain Names—Concepts and Facilities",
    "publisher": "Internet Engineering Task Force",
    "url": "https://www.rfc-editor.org/rfc/rfc1034.html",
    "version": "RFC 1034 (1987)",
    "accessedAt": "2026-10-10",
    "useBasis": "Tài liệu nền tảng về khái niệm DNS và giao thức liên quan. Phần tóm lược được biên soạn độc lập, không sao chép nội dung RFC.",
    "language": "en"
  },
  {
    "id": "src.docker",
    "title": "Build and share a containerized application",
    "publisher": "Docker",
    "url": "https://docs.docker.com/get-started/tutorials/run-an-app/",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.git",
    "title": "Git Book",
    "publisher": "Git project",
    "url": "https://git-scm.com/book/en/v2",
    "version": "Pro Git 2nd edition; online book",
    "accessedAt": "2026-10-09",
    "useBasis": "Đối chiếu tài liệu về quản lý phiên bản; workflow và ví dụ của NexEdu được biên soạn độc lập. Cần kiểm tra riêng giấy phép trước khi tái sử dụng bất kỳ đoạn trích nào.",
    "language": "en"
  },
  {
    "id": "src.html-standard",
    "title": "HTML Standard",
    "publisher": "WHATWG",
    "url": "https://html.spec.whatwg.org/multipage/",
    "version": "Living standard; checked 2026-10-09",
    "accessedAt": "2026-10-10",
    "useBasis": "Tài liệu đối chiếu ngữ nghĩa HTML. Phần giải thích và ví dụ markup của NexEdu được biên soạn độc lập.",
    "language": "en"
  },
  {
    "id": "src.http",
    "title": "RFC 9110: HTTP Semantics",
    "publisher": "Internet Engineering Task Force",
    "url": "https://www.rfc-editor.org/rfc/rfc9110",
    "version": "RFC 9110 (2022)",
    "accessedAt": "2026-10-09",
    "useBasis": "Đối chiếu RFC về ngữ nghĩa HTTP; sự kiện được tóm lược độc lập, không sao chép nội dung RFC.",
    "language": "en"
  },
  {
    "id": "src.java",
    "title": "Java Language Specification, Java SE 21",
    "publisher": "Oracle",
    "url": "https://docs.oracle.com/javase/specs/jls/se21/html/",
    "version": "Java SE 21",
    "accessedAt": "2026-10-09",
    "useBasis": "Đối chiếu đặc tả Java có phiên bản về hành vi ngôn ngữ; phần giải thích và ví dụ của NexEdu được biên soạn độc lập, chỉ dẫn liên kết chứ không sao chép đặc tả. Oracle bảo lưu quyền đối với tài liệu.",
    "language": "en"
  },
  {
    "id": "src.java-api",
    "title": "Java SE 21 API Specification",
    "publisher": "Oracle",
    "url": "https://docs.oracle.com/en/java/javase/21/docs/api/index.html",
    "version": "Java SE 21",
    "accessedAt": "2026-10-09",
    "useBasis": "Đối chiếu hợp đồng API/thư viện lõi Java làm tài liệu đọc thêm; phần giải thích và ví dụ của NexEdu được biên soạn độc lập, không sao chép tài liệu Oracle.",
    "language": "en"
  },
  {
    "id": "src.js-guide",
    "title": "JavaScript Guide",
    "publisher": "Mozilla",
    "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide",
    "version": "Living guide; checked 2026-10-10",
    "accessedAt": "2026-10-10",
    "useBasis": "Tài liệu kỹ thuật để đối chiếu ngữ nghĩa của ngôn ngữ JavaScript. Phần giảng giải và ví dụ của NexEdu được biên soạn độc lập.",
    "language": "en"
  },
  {
    "id": "src.k8s",
    "title": "Kubernetes: Deployments",
    "publisher": "Kubernetes Authors",
    "url": "https://kubernetes.io/docs/concepts/workloads/controllers/deployment/",
    "version": "Direct technical page inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Đối chiếu tài liệu chính thức về khái niệm điều phối; phần giải thích và ví dụ của NexEdu được biên soạn độc lập. Cần ghim phiên bản Kubernetes cho hành vi phụ thuộc phiên bản.",
    "language": "en"
  },
  {
    "id": "src.learn.ci-fowler",
    "title": "Continuous Integration",
    "publisher": "Martin Fowler",
    "url": "https://martinfowler.com/articles/continuousIntegration.html",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.cicd-canary",
    "title": "Canary Release",
    "publisher": "Martin Fowler",
    "url": "https://martinfowler.com/bliki/CanaryRelease.html",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.cicd-definitions",
    "title": "Continuous integration vs delivery vs deployment",
    "publisher": "Atlassian",
    "url": "https://www.atlassian.com/continuous-delivery/principles/continuous-integration-vs-delivery-vs-deployment",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.cicd-node",
    "title": "Building and testing Node.js",
    "publisher": "GitHub",
    "url": "https://docs.github.com/en/actions/use-cases-and-examples/building-and-testing/building-and-testing-nodejs",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.cicd-security",
    "title": "CI/CD Security Cheat Sheet",
    "publisher": "OWASP Foundation",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/CI_CD_Security_Cheat_Sheet.html",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.cloud-responsibility",
    "title": "Describe the shared responsibility model",
    "publisher": "Microsoft Learn",
    "url": "https://learn.microsoft.com/en-us/training/modules/describe-cloud-compute/4-describe-shared-responsibility-model",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.cloud-vi",
    "title": "Điện toán đám mây là gì",
    "publisher": "Microsoft Learn",
    "url": "https://learn.microsoft.com/vi-vn/training/modules/describe-cloud-compute/3-what-cloud-compute",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "vi"
  },
  {
    "id": "src.learn.de-airflow",
    "title": "Airflow: Best Practices for Creating Tasks",
    "publisher": "Apache Airflow contributors",
    "url": "https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html#creating-a-task",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.de-backfill",
    "title": "Data Engineering Zoomcamp: Scheduling and Backfills",
    "publisher": "DataTalks.Club contributors",
    "url": "https://github.com/DataTalksClub/data-engineering-zoomcamp/blob/7f853724310d53efdf37a8d60f2abd0076d977d4/02-workflow-orchestration/08-scheduling-and-backfills.md",
    "version": "Data Engineering Zoomcamp commit 7f853724310d53efdf37a8d60f2abd0076d977d4 (2026-09-14); lesson bodies inspected 2026-10-09",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.de-batchstream",
    "title": "Apache Beam: PCollection characteristics",
    "publisher": "Apache Beam contributors",
    "url": "https://beam.apache.org/documentation/programming-guide/#pcollection-characteristics",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.de-ingestion",
    "title": "Data Engineering Zoomcamp: Data Ingestion",
    "publisher": "DataTalks.Club contributors",
    "url": "https://github.com/DataTalksClub/data-engineering-zoomcamp/blob/7f853724310d53efdf37a8d60f2abd0076d977d4/01-docker-terraform/05-data-ingestion.md",
    "version": "Data Engineering Zoomcamp commit 7f853724310d53efdf37a8d60f2abd0076d977d4 (2026-09-14); lesson bodies inspected 2026-10-09",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.de-quality",
    "title": "dbt: Data tests",
    "publisher": "dbt Labs",
    "url": "https://docs.getdbt.com/docs/build/data-tests",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.dl-generalization",
    "title": "Dive into Deep Learning: Generalization in Deep Learning",
    "publisher": "D2L authors",
    "url": "https://d2l.ai/chapter_multilayer-perceptrons/generalization-deep.html",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.dl-mlp",
    "title": "Dive into Deep Learning: Multilayer Perceptrons",
    "publisher": "Aston Zhang, Zachary C. Lipton, Mu Li and Alexander J. Smola",
    "url": "https://d2l.ai/chapter_multilayer-perceptrons/mlp.html",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.docker-build",
    "title": "Building best practices",
    "publisher": "Docker",
    "url": "https://docs.docker.com/build/building/best-practices/",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.docker-rootless",
    "title": "Rootless mode",
    "publisher": "Docker",
    "url": "https://docs.docker.com/engine/security/rootless/",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.docker-runtime",
    "title": "Running containers",
    "publisher": "Docker",
    "url": "https://docs.docker.com/engine/containers/run/",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.docker-secrets",
    "title": "Build secrets",
    "publisher": "Docker",
    "url": "https://docs.docker.com/build/building/secrets/",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.docker-volumes",
    "title": "Volumes",
    "publisher": "Docker",
    "url": "https://docs.docker.com/engine/storage/volumes/",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.er-design",
    "title": "Designing an ER Diagram",
    "publisher": "Mike Dane / Giraffe Academy",
    "url": "https://www.giraffeacademy.com/databases/sql/designing-an-er-diagram/",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.http-idempotency",
    "title": "RFC 9110: Common Method Properties",
    "publisher": "IETF HTTP Working Group",
    "url": "https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.http-overview",
    "title": "Overview of HTTP",
    "publisher": "MDN contributors",
    "url": "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.java-basics",
    "title": "Java Programming MOOC: Programming Basics",
    "publisher": "University of Helsinki",
    "url": "https://java-programming.mooc.fi/part-1",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.java-objects",
    "title": "Java Programming MOOC: Object-Oriented Programming",
    "publisher": "University of Helsinki",
    "url": "https://java-programming.mooc.fi/part-4",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.js-async",
    "title": "Async/await",
    "publisher": "Ilya Kantor / javascript.info",
    "url": "https://javascript.info/async-await",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.k8s-deploy",
    "title": "Using kubectl to Create a Deployment",
    "publisher": "Kubernetes contributors",
    "url": "https://kubernetes.io/docs/tutorials/kubernetes-basics/deploy-app/deploy-intro/",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.k8s-probes",
    "title": "Liveness, Readiness, and Startup Probes",
    "publisher": "Kubernetes contributors",
    "url": "https://kubernetes.io/docs/concepts/workloads/pods/probes/",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.k8s-resources",
    "title": "Resource Management for Pods and Containers",
    "publisher": "Kubernetes contributors",
    "url": "https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.k8s-service",
    "title": "Using a Service to Expose Your App",
    "publisher": "Kubernetes contributors",
    "url": "https://kubernetes.io/docs/tutorials/kubernetes-basics/expose/expose-intro/",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.k8s-services",
    "title": "Service",
    "publisher": "Kubernetes contributors",
    "url": "https://kubernetes.io/docs/concepts/services-networking/service/",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.llm-evals",
    "title": "Working with evals",
    "publisher": "OpenAI",
    "url": "https://developers.openai.com/api/docs/guides/evals",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.llm-output",
    "title": "Structured model outputs",
    "publisher": "OpenAI",
    "url": "https://developers.openai.com/api/docs/guides/structured-outputs",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.llm-rag-eval",
    "title": "Evaluate a RAG application",
    "publisher": "LangChain / LangSmith contributors",
    "url": "https://docs.langchain.com/langsmith/evaluate-rag-tutorial",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.llm-security",
    "title": "LLM Prompt Injection Prevention Cheat Sheet",
    "publisher": "OWASP Foundation",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.llm-tools",
    "title": "Function calling",
    "publisher": "OpenAI",
    "url": "https://developers.openai.com/api/docs/guides/function-calling",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.ml-generalization-vi",
    "title": "Datasets, generalization, and overfitting — bản tiếng Việt",
    "publisher": "Google Machine Learning Crash Course",
    "url": "https://developers.google.com/machine-learning/crash-course/overfitting?hl=vi",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "vi"
  },
  {
    "id": "src.learn.ml-metrics",
    "title": "scikit-learn: Metrics and scoring",
    "publisher": "scikit-learn contributors",
    "url": "https://scikit-learn.org/stable/modules/model_evaluation.html",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.ml-metrics-vi",
    "title": "Google MLCC: Accuracy, precision, recall (tiếng Việt)",
    "publisher": "Google Machine Learning Crash Course",
    "url": "https://developers.google.com/machine-learning/crash-course/classification/accuracy-precision-recall?hl=vi",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "vi"
  },
  {
    "id": "src.learn.ml-production",
    "title": "Production ML systems: Monitoring pipelines",
    "publisher": "Google Machine Learning Crash Course",
    "url": "https://developers.google.com/machine-learning/crash-course/production-ml-systems/monitoring?hl=en",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.node-env",
    "title": "How to read environment variables from Node.js",
    "publisher": "Node.js contributors",
    "url": "https://nodejs.org/en/learn/command-line/how-to-read-environment-variables-from-nodejs",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.node-loop",
    "title": "The Node.js Event Loop",
    "publisher": "Node.js contributors",
    "url": "https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.node-modules",
    "title": "Node.js: CommonJS modules",
    "publisher": "Node.js contributors",
    "url": "https://nodejs.org/api/modules.html",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.normalization",
    "title": "Database Normalization",
    "publisher": "StudyTonight",
    "url": "https://www.studytonight.com/dbms/database-normalization.php",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.obs-signals",
    "title": "OpenTelemetry: Signals",
    "publisher": "OpenTelemetry contributors",
    "url": "https://opentelemetry.io/docs/concepts/signals/",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.obs-slo",
    "title": "Service Level Objectives",
    "publisher": "Google SRE Book",
    "url": "https://sre.google/sre-book/service-level-objectives/",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.obs-use",
    "title": "The USE Method",
    "publisher": "Brendan Gregg",
    "url": "https://www.brendangregg.com/usemethod.html",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.python-cs50",
    "title": "CS50P Lecture 0: Functions, Variables",
    "publisher": "David J. Malan / Harvard CS50",
    "url": "https://www.youtube.com/watch?v=JP7ITIXGpHk",
    "version": "CS50P 2022 Lecture 0; English Harvard subtitles inspected 2026-10-09",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.react-component",
    "title": "Your First Component",
    "publisher": "React contributors",
    "url": "https://react.dev/learn/your-first-component",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.react-effects",
    "title": "You Might Not Need an Effect",
    "publisher": "React contributors",
    "url": "https://react.dev/learn/you-might-not-need-an-effect",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.react-lists",
    "title": "Rendering Lists",
    "publisher": "React contributors",
    "url": "https://react.dev/learn/rendering-lists",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.react-state",
    "title": "State: A Component’s Memory",
    "publisher": "React contributors",
    "url": "https://react.dev/learn/state-a-components-memory",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.security-authz",
    "title": "Authorization Cheat Sheet",
    "publisher": "OWASP Foundation",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.security-dependencies",
    "title": "Vulnerable Dependency Management Cheat Sheet",
    "publisher": "OWASP Foundation",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/Vulnerable_Dependency_Management_Cheat_Sheet.html",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.security-secrets",
    "title": "Secrets Management Cheat Sheet",
    "publisher": "OWASP Foundation",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.security-sqli",
    "title": "SQL Injection Prevention Cheat Sheet",
    "publisher": "OWASP Foundation",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.security-threat",
    "title": "Threat Modeling Cheat Sheet",
    "publisher": "OWASP Foundation",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.security-xss",
    "title": "Cross Site Scripting Prevention Cheat Sheet",
    "publisher": "OWASP Foundation",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.learn.sql-aggregate",
    "title": "PostgreSQL 18: Aggregate Functions",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/tutorial-agg.html",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.sql-null",
    "title": "PostgreSQL 18: Comparison Functions and Operators",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/functions-comparison.html",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.sql-transaction",
    "title": "PostgreSQL 18: Transactions",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/tutorial-transactions.html",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.sqlbolt-joins",
    "title": "SQLBolt: Multi-table queries with JOINs",
    "publisher": "SQLBolt",
    "url": "https://sqlbolt.com/lesson/select_queries_with_joins",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.sqlbolt-select",
    "title": "SQLBolt: SELECT queries 101",
    "publisher": "SQLBolt",
    "url": "https://sqlbolt.com/lesson/select_queries_introduction",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.test-e2e-cost",
    "title": "Just Say No to More End-to-End Tests",
    "publisher": "Google Testing Blog",
    "url": "https://testing.googleblog.com/2015/04/just-say-no-to-more-end-to-end-tests.html",
    "version": "Living documentation inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Chỉ dùng làm liên kết tới bài viết phân tích chi phí và độ ổn định của kiểm thử E2E so với unit/integration test; NexEdu biên soạn độc lập phần giải thích tiếng Việt.",
    "language": "en"
  },
  {
    "id": "src.learn.test-pyramid",
    "title": "The Practical Test Pyramid",
    "publisher": "Ham Vocke / Martin Fowler",
    "url": "https://martinfowler.com/articles/practical-test-pyramid.html",
    "version": "Living documentation inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu về tháp kiểm thử, ranh giới unit/integration/contract/E2E và test doubles; NexEdu biên soạn độc lập phần giải thích tiếng Việt.",
    "language": "en"
  },
  {
    "id": "src.learn.ts-everyday",
    "title": "TypeScript Handbook: Everyday Types",
    "publisher": "Microsoft",
    "url": "https://www.typescriptlang.org/docs/handbook/2/everyday-types.html",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.web-accessibility",
    "title": "HTML: A good basis for accessibility",
    "publisher": "MDN contributors",
    "url": "https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Accessibility/HTML",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.web-fetch",
    "title": "Using the Fetch API",
    "publisher": "MDN contributors",
    "url": "https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.web-layout",
    "title": "Introduction to CSS layout",
    "publisher": "MDN contributors",
    "url": "https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/CSS_layout/Introduction",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.learn.web-semantic",
    "title": "Structuring documents",
    "publisher": "MDN contributors",
    "url": "https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content/Structuring_documents",
    "version": "Public body inspected 2026-10-09; living documentation",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng để đối chiếu kỹ thuật và dẫn tới nguồn bên ngoài. Không sao chép văn xuôi, mã, phương tiện hay sơ đồ; cần xác minh quyền riêng của nguồn trước khi tái tạo nội dung trong tương lai.",
    "language": "en"
  },
  {
    "id": "src.linux-chmod",
    "title": "chmod(2)",
    "publisher": "Linux man-pages / Debian",
    "url": "https://manpages.debian.org/bookworm/manpages-dev/chmod.2.en.html",
    "version": "Living documentation inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Inspected chmod(2) DESCRIPTION: owner/group/other permission bits and caller ownership requirements; supports file permissions only.",
    "language": "en"
  },
  {
    "id": "src.linux-ip",
    "title": "ip(7)",
    "publisher": "Linux man-pages project",
    "url": "https://man7.org/linux/man-pages/man7/ip.7.html",
    "version": "Linux man-pages inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Inspected ip(7) DESCRIPTION: IPv4 addressing, routing and socket network behavior; supports host networking only.",
    "language": "en"
  },
  {
    "id": "src.linux-ps",
    "title": "ps(1)",
    "publisher": "procps / Debian",
    "url": "https://manpages.debian.org/bookworm/procps/ps.1.en.html",
    "version": "Living documentation inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Inspected ps(1) PROCESS SELECTION and STANDARD FORMAT SPECIFIERS: PID, effective user, process state and command; supports observing process identity, not resolver behavior.",
    "language": "en"
  },
  {
    "id": "src.linux-resolv",
    "title": "resolv.conf(5)",
    "publisher": "Linux man-pages / Debian",
    "url": "https://manpages.debian.org/bookworm/manpages/resolv.conf.5.en.html",
    "version": "Living documentation inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Inspected resolv.conf(5) DESCRIPTION: nameserver/search/options resolver configuration; supports resolver diagnosis only.",
    "language": "en"
  },
  {
    "id": "src.linux-signal",
    "title": "signal(7)",
    "publisher": "Linux man-pages / Debian",
    "url": "https://manpages.debian.org/bookworm/manpages/signal.7.en.html",
    "version": "Living documentation inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Inspected signal(7) DESCRIPTION and standard signals: default actions, handling and termination; supports process lifecycle, not permissions or DNS.",
    "language": "en"
  },
  {
    "id": "src.mdn",
    "title": "Event bubbling",
    "publisher": "MDN contributors",
    "url": "https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting/Event_bubbling",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.ml",
    "title": "Common pitfalls and recommended practices",
    "publisher": "scikit-learn contributors",
    "url": "https://scikit-learn.org/stable/common_pitfalls.html",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.nist-stat",
    "title": "NIST/SEMATECH e-Handbook of Statistical Methods",
    "publisher": "National Institute of Standards and Technology",
    "url": "https://www.itl.nist.gov/div898/handbook/",
    "version": "Online handbook; checked 2026-10-10",
    "accessedAt": "2026-10-10",
    "useBasis": "Tham chiếu thống kê của corpus gốc; HTTP 502 khi kiểm tra 2026-10-14, chưa xác nhận truy cập hiện tại. Các Item có chương OpenStax thay thế để đọc sâu; ví dụ NexEdu được biên soạn độc lập.",
    "language": "en"
  },
  {
    "id": "src.node",
    "title": "Anatomy of an HTTP Transaction",
    "publisher": "Node.js contributors",
    "url": "https://nodejs.org/en/learn/http/anatomy-of-an-http-transaction",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.official.angular",
    "title": "Angular Documentation",
    "publisher": "Google LLC",
    "url": "https://angular.dev/overview",
    "version": "Angular 17+ Modern Guide",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu tham chiếu kiến trúc Angular, Signals, Dependency Injection, RxJS và Reactive Forms.",
    "language": "en"
  },
  {
    "id": "src.official.ansible",
    "title": "Ansible Community Documentation",
    "publisher": "Red Hat Inc.",
    "url": "https://docs.ansible.com/ansible/latest/index.html",
    "version": "Ansible 9+ / Core 2.16+",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu tự động hóa cấu hình bằng Playbooks, Modules, tính Idempotency và Roles.",
    "language": "en"
  },
  {
    "id": "src.official.aspnet-core",
    "title": "ASP.NET Core Documentation & Architecture",
    "publisher": "Microsoft Corporation",
    "url": "https://learn.microsoft.com/en-us/aspnet/core/",
    "version": "ASP.NET Core 8.0 Reference",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu middleware pipeline, dependency injection, Controller / Minimal APIs và Entity Framework Core.",
    "language": "en"
  },
  {
    "id": "src.official.aws",
    "title": "AWS Documentation: Core Services & Architecture",
    "publisher": "Amazon Web Services Inc.",
    "url": "https://docs.aws.amazon.com/",
    "version": "AWS Official Documentation 2026",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu kiến trúc hạ tầng đám mây: EC2, S3, RDS, Lambda, VPC và mô hình bảo mật IAM.",
    "language": "en"
  },
  {
    "id": "src.official.azure",
    "title": "Microsoft Azure Documentation",
    "publisher": "Microsoft Corporation",
    "url": "https://learn.microsoft.com/en-us/azure/",
    "version": "Azure Documentation 2026",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu dịch vụ ảo hóa, Azure App Services, Blob Storage, Virtual Network và Microsoft Entra ID.",
    "language": "en"
  },
  {
    "id": "src.official.bash",
    "title": "Bash Reference Manual",
    "publisher": "GNU / Bash maintainer Chet Ramey",
    "url": "https://tiswww.case.edu/php/chet/bash/bashref.html",
    "version": "GNU Bash Reference Manual 5.3, 18 May 2025; inspected 2026-10-14",
    "accessedAt": "2026-10-14",
    "useBasis": "Bash maintainer-hosted GNU manual replaces unreachable GNU destination. Independently authored explanations; version-specific features must be checked against installed Bash.",
    "language": "en"
  },
  {
    "id": "src.official.cpp",
    "title": "C++ Reference & ISO Standard Guidelines",
    "publisher": "cppreference.com / Standard C++ Foundation",
    "url": "https://en.cppreference.com/w/cpp",
    "version": "C++20 / C++23 Reference",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu cú pháp C++, con trỏ thông minh, RAII, STL containers, thuật toán và templates.",
    "language": "en"
  },
  {
    "id": "src.official.csharp",
    "title": "C# Language Documentation & .NET Guide",
    "publisher": "Microsoft Corporation",
    "url": "https://learn.microsoft.com/en-us/dotnet/csharp/",
    "version": ".NET 8 / C# 12 Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu chuẩn về cú pháp C#, LINQ, async/await, memory management và nền tảng .NET runtime.",
    "language": "en"
  },
  {
    "id": "src.official.css",
    "title": "MDN CSS Layout and Cascade Guides",
    "publisher": "Mozilla Corporation",
    "url": "https://developer.mozilla.org/en-US/docs/Web/CSS",
    "version": "Living Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu đối chiếu Box Model, Flexbox, Grid, Cascade, Specificity và Responsive Design.",
    "language": "en"
  },
  {
    "id": "src.official.django",
    "title": "Django Documentation: The Web framework for perfectionists",
    "publisher": "Django Software Foundation",
    "url": "https://docs.djangoproject.com/en/stable/",
    "version": "Django 5.0+ Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu chuẩn về Django ORM, URL routing, generic views, authentication và migration system.",
    "language": "en"
  },
  {
    "id": "src.official.docker",
    "title": "Docker Engine & Compose Documentation",
    "publisher": "Docker Inc.",
    "url": "https://docs.docker.com/get-started/",
    "version": "Docker 26+ Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu xây dựng container images, layers, multi-stage build, container networking và Compose orchestration.",
    "language": "en"
  },
  {
    "id": "src.official.fastapi",
    "title": "FastAPI Tutorial - User Guide",
    "publisher": "Sebastián Ramírez / FastAPI Team",
    "url": "https://fastapi.tiangolo.com/tutorial/",
    "version": "FastAPI 0.110+ Guide",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu khai báo API bất đồng bộ, Pydantic type validation, Dependency Injection và OpenAPI spec.",
    "language": "en"
  },
  {
    "id": "src.official.gcp",
    "title": "Google Cloud Platform Documentation",
    "publisher": "Google Cloud",
    "url": "https://cloud.google.com/docs",
    "version": "GCP Documentation 2026",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu Compute Engine, Google Kubernetes Engine (GKE), Cloud Run, Cloud Storage và IAM.",
    "language": "en"
  },
  {
    "id": "src.official.git",
    "title": "Pro Git Book & Official Documentation",
    "publisher": "Scott Chacon & Ben Straub / Git Community",
    "url": "https://git-scm.com/doc",
    "version": "Git 2.44+ Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu mô hình commit graph, nhánh, merge, rebase, giải quyết xung đột và khôi phục lịch sử với reflog.",
    "language": "en"
  },
  {
    "id": "src.official.github-actions",
    "title": "GitHub Actions Documentation",
    "publisher": "GitHub, Inc.",
    "url": "https://docs.github.com/en/actions",
    "version": "Living Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu chuẩn về quy trình CI/CD, runners, workflows, jobs, matrix builds và bảo mật actions.",
    "language": "en"
  },
  {
    "id": "src.official.golang",
    "title": "The Go Programming Language Documentation",
    "publisher": "The Go Authors / Google",
    "url": "https://go.dev/doc/",
    "version": "Go 1.22+ Standard Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu chính thức về cú pháp Go, goroutines, channels, interfaces và cấu trúc package. Diễn giải tiếng Việt của NexEdu được biên soạn độc lập.",
    "language": "en"
  },
  {
    "id": "src.official.html",
    "title": "HTML Living Standard",
    "publisher": "WHATWG",
    "url": "https://html.spec.whatwg.org/multipage/",
    "version": "Living Standard 2026",
    "accessedAt": "2026-10-11",
    "useBasis": "Quy chuẩn cấu trúc ngữ nghĩa HTML, phần tử biểu mẫu và hành vi DOM của trình duyệt.",
    "language": "en"
  },
  {
    "id": "src.official.ietf-http",
    "title": "RFC 9110: HTTP Semantics",
    "publisher": "Internet Engineering Task Force (IETF)",
    "url": "https://www.rfc-editor.org/rfc/rfc9110.html",
    "version": "RFC 9110 (2022)",
    "accessedAt": "2026-10-11",
    "useBasis": "Quy chuẩn nền tảng về phương thức HTTP, mã trạng thái status code, headers và cơ chế caching an toàn.",
    "language": "en"
  },
  {
    "id": "src.official.ietf-tcp",
    "title": "RFC 9293: Transmission Control Protocol (TCP)",
    "publisher": "Internet Engineering Task Force (IETF)",
    "url": "https://www.rfc-editor.org/rfc/rfc9293.html",
    "version": "RFC 9293 (2022)",
    "accessedAt": "2026-10-11",
    "useBasis": "Quy chuẩn giao thức truyền tải TCP, cơ chế 3-way handshake, luồng byte có thứ tự và quản lý tắc nghẽn.",
    "language": "en"
  },
  {
    "id": "src.official.ietf-tls",
    "title": "RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3",
    "publisher": "Internet Engineering Task Force (IETF)",
    "url": "https://www.rfc-editor.org/rfc/rfc8446.html",
    "version": "RFC 8446 (2018)",
    "accessedAt": "2026-10-11",
    "useBasis": "Quy chuẩn bắt tay mã hóa TLS 1.3, trao đổi khóa và xác minh chứng chỉ số máy chủ an toàn.",
    "language": "en"
  },
  {
    "id": "src.official.istqb",
    "title": "ISTQB Certified Tester Foundation Level Syllabus",
    "publisher": "International Software Testing Qualifications Board",
    "url": "https://istqb.org/",
    "version": "CTFL Syllabus v4.0.1",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu thuật ngữ chuẩn về kiểm thử phần mềm, kiểm thử dựa trên rủi ro, phân loại lỗi và chiến lược kiểm thử.",
    "language": "en"
  },
  {
    "id": "src.official.java",
    "title": "The Java Tutorials & SE Documentation",
    "publisher": "Oracle Corporation",
    "url": "https://docs.oracle.com/en/java/javase/21/docs/api/",
    "version": "Java SE 21 LTS Reference",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu chuẩn về JVM, hướng đối tượng, Collections, Generics, Concurrency và I/O Streams của Java.",
    "language": "en"
  },
  {
    "id": "src.official.javascript",
    "title": "MDN Web Docs: JavaScript Guide",
    "publisher": "Mozilla Corporation",
    "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide",
    "version": "Living Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu chuẩn đối chiếu ngữ nghĩa JavaScript, event loop, Promise, prototype và closure.",
    "language": "en"
  },
  {
    "id": "src.official.kafka",
    "title": "Apache Kafka Documentation",
    "publisher": "Apache Software Foundation",
    "url": "https://kafka.apache.org/documentation/",
    "version": "Kafka 3.7+ Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu kiến trúc Event Streaming phân tán: Topics, Partitions, Offset commit, Consumer Groups và Rebalancing.",
    "language": "en"
  },
  {
    "id": "src.official.kubernetes",
    "title": "Kubernetes Documentation: Concepts & Architecture",
    "publisher": "Cloud Native Computing Foundation (CNCF)",
    "url": "https://kubernetes.io/docs/home/",
    "version": "Kubernetes 1.30+ Reference",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu kiến trúc control plane, Pods, Deployments, Services, Ingress, ConfigMaps, Secrets và Storage.",
    "language": "en"
  },
  {
    "id": "src.official.langchain",
    "title": "LangChain Documentation & Architecture",
    "publisher": "LangChain, Inc.",
    "url": "https://python.langchain.com/docs/",
    "version": "0.2+ Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu tham chiếu về RAG, Vector Stores, Chains, Hybrid Search và Cross-Encoder Re-ranking.",
    "language": "en"
  },
  {
    "id": "src.official.linux-man",
    "title": "Linux Programmer’s Manual & Man Pages",
    "publisher": "Linux man-pages project",
    "url": "https://man7.org/linux/man-pages/",
    "version": "Linux man-pages 6.x",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu chính thức về tiến trình (ps, kill), tín hiệu (signal), quyền tệp (chmod, chown) và socket mạng.",
    "language": "en"
  },
  {
    "id": "src.official.martin-fowler-microservices",
    "title": "Microservices Architecture & Design Guide",
    "publisher": "Martin Fowler / ThoughtWorks",
    "url": "https://martinfowler.com/articles/microservices.html",
    "version": "Living Architecture Guide",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu nguyên lý phân rã dịch vụ, Bounded Context, phi tập trung hóa quản lý dữ liệu và tự động hóa hạ tầng.",
    "language": "en"
  },
  {
    "id": "src.official.microsoft-cloud-design-patterns",
    "title": "Cloud Design Patterns: Architectural Patterns",
    "publisher": "Microsoft Azure Architecture Center",
    "url": "https://learn.microsoft.com/en-us/azure/architecture/patterns/",
    "version": "Living Architecture Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu các mẫu kiến trúc phân tán: Circuit Breaker, Retry, CQRS, Event Sourcing, Sidecar và Gateway Offloading.",
    "language": "en"
  },
  {
    "id": "src.official.mlflow",
    "title": "MLflow Documentation & MLOps Platform",
    "publisher": "Linux Foundation / Databricks",
    "url": "https://mlflow.org/docs/latest/index.html",
    "version": "Living Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu chuẩn về quản lý vòng đời Machine Learning, Model Registry, Monitoring và Tracking.",
    "language": "en"
  },
  {
    "id": "src.official.mongodb",
    "title": "MongoDB Manual: Core Concepts & Aggregation",
    "publisher": "MongoDB Inc.",
    "url": "https://www.mongodb.com/docs/manual/",
    "version": "MongoDB 7.0+ Manual",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu mô hình tài liệu BSON, Aggregation Pipeline, indexing và replica sets.",
    "language": "en"
  },
  {
    "id": "src.official.mysql",
    "title": "MySQL Reference Manual",
    "publisher": "Oracle Corporation",
    "url": "https://dev.mysql.com/doc/refman/8.4/en/",
    "version": "MySQL 8.4 LTS Reference",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu cấu trúc lưu trữ InnoDB, khóa dòng (row locking), isolation levels và binlog replication.",
    "language": "en"
  },
  {
    "id": "src.official.nestjs",
    "title": "NestJS Documentation: Overview & Fundamentals",
    "publisher": "Trilon LLC / NestJS Team",
    "url": "https://docs.nestjs.com/",
    "version": "NestJS 10+ Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu kiến trúc modular, Controller, Provider, Middleware, Guards và Interceptors trong Node.js.",
    "language": "en"
  },
  {
    "id": "src.official.nextjs",
    "title": "Next.js Documentation: App Router",
    "publisher": "Vercel Inc.",
    "url": "https://nextjs.org/docs",
    "version": "Next.js 14+ App Router Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu Server Components, Server Actions, Client Components, SSR/SSG và caching layers.",
    "language": "en"
  },
  {
    "id": "src.official.nist-cybersecurity",
    "title": "NIST Cybersecurity Framework (CSF 2.0)",
    "publisher": "National Institute of Standards and Technology",
    "url": "https://www.nist.gov/cyberframework",
    "version": "NIST CSF 2.0 (2024)",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu khung quản lý rủi ro an toàn thông tin: Identify, Protect, Detect, Respond, Recover và Govern.",
    "language": "en"
  },
  {
    "id": "src.official.nist-stat",
    "title": "NIST/SEMATECH e-Handbook of Statistical Methods",
    "publisher": "National Institute of Standards and Technology",
    "url": "https://www.itl.nist.gov/div898/handbook/",
    "version": "Online Handbook",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu phương pháp thống kê trong corpus gốc; HTTP 502 khi kiểm tra 2026-10-14, chưa xác nhận truy cập hiện tại. Giữ stable ID và provenance lịch sử; không dùng làm bằng chứng link đang hoạt động.",
    "language": "en"
  },
  {
    "id": "src.official.nodejs",
    "title": "Node.js API Reference Documentation",
    "publisher": "OpenJS Foundation",
    "url": "https://nodejs.org/docs/latest/api/",
    "version": "Node.js 20+ LTS Reference",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu chuẩn về Event Loop, non-blocking I/O, Buffer, Stream, HTTP module và worker threads.",
    "language": "en"
  },
  {
    "id": "src.official.owasp-top10",
    "title": "OWASP Top 10:2025",
    "publisher": "OWASP Foundation",
    "url": "https://owasp.org/www-project-top-ten/",
    "version": "OWASP Top 10:2025; live official list inspected 2026-11-24",
    "accessedAt": "2026-10-11",
    "useBasis": "Risk-category taxonomy for awareness and prioritization only; does not provide implementation guidance or prove controls operate.",
    "language": "en"
  },
  {
    "id": "src.official.pact",
    "title": "Pact Documentation: Consumer-Driven Contract Testing",
    "publisher": "Pact Foundation",
    "url": "https://docs.pact.io/",
    "version": "Pact Specification v3 / v4",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu cơ chế xác minh hợp đồng API phân tán giữa bên gọi (Consumer) và bên cung cấp (Provider).",
    "language": "en"
  },
  {
    "id": "src.official.php",
    "title": "PHP Manual - Language Reference",
    "publisher": "The PHP Group",
    "url": "https://www.php.net/manual/en/langref.php",
    "version": "PHP 8.3+ Reference",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu tham chiếu cú pháp PHP hiện đại, typing, OOP, Composer và xử lý web request.",
    "language": "en"
  },
  {
    "id": "src.official.playwright",
    "title": "Playwright Documentation: Getting Started & Best Practices",
    "publisher": "Microsoft Corporation",
    "url": "https://playwright.dev/docs/intro",
    "version": "Playwright v1.42+ Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu kỹ thuật tự động hóa kiểm thử trình duyệt, Page Object Model, network mocking và assertions.",
    "language": "en"
  },
  {
    "id": "src.official.postgresql",
    "title": "PostgreSQL Database Documentation",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/current/",
    "version": "PostgreSQL 16+ Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu chuẩn về quan hệ, transactions ACID, MVCC, indexes B-tree/GIN, JSONB và execution plan EXPLAIN.",
    "language": "en"
  },
  {
    "id": "src.official.python",
    "title": "Python 3 Documentation & Tutorial",
    "publisher": "Python Software Foundation",
    "url": "https://docs.python.org/3/tutorial/",
    "version": "Python 3.12+ Living Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu chuẩn xác thực cú pháp, kiểu dữ liệu, hàm, module và cơ chế xử lý ngoại lệ của Python. Nội dung NexEdu biên soạn tóm lược độc lập.",
    "language": "en"
  },
  {
    "id": "src.official.pytorch",
    "title": "PyTorch Documentation & Deep Learning Tutorials",
    "publisher": "PyTorch Foundation / Linux Foundation",
    "url": "https://pytorch.org/docs/stable/",
    "version": "PyTorch 2.3+ Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu tính toán Tensor, Autograd, xây dựng mạng nơ-ron (nn.Module), tối ưu hóa và huấn luyện mô hình sâu.",
    "language": "en"
  },
  {
    "id": "src.official.react",
    "title": "React Documentation: Quick Start & Hooks",
    "publisher": "Meta Open Source / React Core Team",
    "url": "https://react.dev/learn",
    "version": "React 18 / 19 Core Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu kiến trúc component, rendering cycle, Hooks, state preservation và Server Components.",
    "language": "en"
  },
  {
    "id": "src.official.react-native",
    "title": "React Native Documentation",
    "publisher": "Meta Platforms, Inc.",
    "url": "https://reactnative.dev/docs/getting-started",
    "version": "Living Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu chuẩn về phát triển ứng dụng di động đa nền tảng iOS và Android, navigation và lưu trữ.",
    "language": "en"
  },
  {
    "id": "src.official.redis",
    "title": "Redis Documentation & Command Reference",
    "publisher": "Redis Ltd.",
    "url": "https://redis.io/docs/latest/",
    "version": "Redis 7.2+ Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu cấu trúc dữ liệu in-memory, các mẫu thiết kế caching, eviction policies và cơ chế bền vững RDB/AOF.",
    "language": "en"
  },
  {
    "id": "src.official.rust",
    "title": "The Rust Programming Language (The Book)",
    "publisher": "Rust Foundation",
    "url": "https://doc.rust-lang.org/book/",
    "version": "Rust 2021 Edition / Living Book",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu tham chiếu chuẩn về Ownership, Borrowing, Lifetimes, Traits và an toàn bộ nhớ trong Rust. Phần diễn giải của NexEdu tự biên tập.",
    "language": "en"
  },
  {
    "id": "src.official.scikit-learn",
    "title": "scikit-learn User Guide: Machine Learning in Python",
    "publisher": "scikit-learn Developers",
    "url": "https://scikit-learn.org/stable/user_guide.html",
    "version": "scikit-learn 1.4+ Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu thuật toán học có giám sát/không giám sát, tiền xử lý dữ liệu, cross-validation và chỉ số đánh giá mô hình.",
    "language": "en"
  },
  {
    "id": "src.official.spark",
    "title": "Apache Spark Documentation: Quick Start & Spark SQL",
    "publisher": "Apache Software Foundation",
    "url": "https://spark.apache.org/docs/latest/",
    "version": "Apache Spark 3.5+ Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu tính toán song song phân tán trên bộ nhớ, RDD, DataFrames, Spark SQL và Structured Streaming.",
    "language": "en"
  },
  {
    "id": "src.official.spring-boot",
    "title": "Spring Boot Reference Documentation",
    "publisher": "VMware Tanzu / Spring Team",
    "url": "https://docs.spring.io/spring-boot/reference/",
    "version": "Spring Boot 3.2+ Reference",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu cơ chế Dependency Injection, auto-configuration, MVC, Spring Data và Actuator.",
    "language": "en"
  },
  {
    "id": "src.official.tailwindcss",
    "title": "Tailwind CSS Documentation",
    "publisher": "Tailwind Labs Inc.",
    "url": "https://tailwindcss.com/docs",
    "version": "Tailwind CSS v3.4+ / v4",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu tham chiếu thiết kế utility-first, responsive modifiers, dark mode và cấu hình tokens.",
    "language": "en"
  },
  {
    "id": "src.official.terraform",
    "title": "Terraform Documentation & Language Reference",
    "publisher": "HashiCorp Inc.",
    "url": "https://developer.hashicorp.com/terraform/docs",
    "version": "Terraform 1.8+ Reference",
    "accessedAt": "2026-10-11",
    "useBasis": "Tham chiếu cú pháp khai báo HCL, state management, execution plan và module composition.",
    "language": "en"
  },
  {
    "id": "src.official.typescript",
    "title": "TypeScript Handbook",
    "publisher": "Microsoft Corporation",
    "url": "https://www.typescriptlang.org/docs/handbook/intro.html",
    "version": "TypeScript 5.x Documentation",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu chuẩn về Type System, Interfaces, Generics, Narrowing và module boundary của TypeScript.",
    "language": "en"
  },
  {
    "id": "src.official.vue",
    "title": "Vue.js Documentation - Guide",
    "publisher": "Vue Core Team",
    "url": "https://vuejs.org/guide/introduction.html",
    "version": "Vue 3 Composition API",
    "accessedAt": "2026-10-11",
    "useBasis": "Tài liệu tham chiếu cơ chế phản ứng Reactivity, Composition API, SFC và hệ sinh thái Pinia.",
    "language": "en"
  },
  {
    "id": "src.official.web-vitals",
    "title": "Web Vitals Guidelines & Measurement",
    "publisher": "Google Chrome Team",
    "url": "https://web.dev/articles/vitals",
    "version": "Living Guidance 2026",
    "accessedAt": "2026-10-11",
    "useBasis": "Đối chiếu định nghĩa và phương pháp đo lường các chỉ số trải nghiệm người dùng web (LCP, INP, CLS).",
    "language": "en"
  },
  {
    "id": "src.openai",
    "title": "OpenAI API Documentation: Text generation",
    "publisher": "OpenAI",
    "url": "https://developers.openai.com/api/docs/guides/text",
    "version": "Living API guide; snapshot observed 2026-10-09",
    "accessedAt": "2026-10-09",
    "useBasis": "Đối chiếu một cách triển khai API tạo văn bản đặc thù nhà cung cấp; nội dung cốt lõi vẫn trung lập nhà cung cấp và được biên soạn độc lập. Cần xác minh hành vi API trước khi phát hành hướng dẫn phụ thuộc triển khai.",
    "language": "en"
  },
  {
    "id": "src.pact-how-it-works",
    "title": "How Pact works",
    "publisher": "Pact Foundation",
    "url": "https://docs.pact.io/getting_started/how_pact_works",
    "version": "Pact documentation; checked 2026-10-10",
    "accessedAt": "2026-10-10",
    "useBasis": "Tài liệu chính thức đối chiếu cách consumer và provider xác minh hợp đồng bằng Pact. Phần giải thích và ví dụ của NexEdu được biên soạn độc lập; không sao chép tài liệu.",
    "language": "en"
  },
  {
    "id": "src.pandas",
    "title": "Pandas User Guide",
    "publisher": "NumFOCUS / pandas project",
    "url": "https://pandas.pydata.org/docs/user_guide/",
    "version": "Stable documentation; checked 2026-10-10",
    "accessedAt": "2026-10-10",
    "useBasis": "Tài liệu đối chiếu khám phá và biến đổi dữ liệu; các ví dụ của NexEdu được biên soạn độc lập.",
    "language": "en"
  },
  {
    "id": "src.perf",
    "title": "Monitoring Distributed Systems",
    "publisher": "Rob Ewaschuk / Google SRE Book",
    "url": "https://sre.google/sre-book/monitoring-distributed-systems/",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.postgres",
    "title": "PostgreSQL 18 Documentation: Tutorial and SQL Commands",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/tutorial.html",
    "version": "PostgreSQL 18",
    "accessedAt": "2026-10-09",
    "useBasis": "Đối chiếu tài liệu cơ sở dữ liệu chính thức về truy vấn quan hệ và transaction; ví dụ SQL được biên soạn mới và hành vi riêng của PostgreSQL được ghi rõ.",
    "language": "en"
  },
  {
    "id": "src.python",
    "title": "Python Tutorial: Data Structures",
    "publisher": "Python Software Foundation",
    "url": "https://docs.python.org/3.14/tutorial/datastructures.html",
    "version": "Python 3.14.8; PSF License Version 2; example recipes may have separate Zero Clause BSD terms",
    "accessedAt": "2026-10-09",
    "useBasis": "Đối chiếu tài liệu Python chính thức về collection và iteration; nội dung, ví dụ của NexEdu được biên soạn độc lập, không sao chép tài liệu hay recipe.",
    "language": "en"
  },
  {
    "id": "src.python-controlflow",
    "title": "Python 3.14: More Control Flow Tools",
    "publisher": "Python Software Foundation",
    "url": "https://docs.python.org/3.14/tutorial/controlflow.html",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.python-errors",
    "title": "Python Tutorial: Errors and Exceptions",
    "publisher": "Python Software Foundation",
    "url": "https://docs.python.org/3.14/tutorial/errors.html",
    "version": "Python 3.14.8; PSF License Version 2",
    "accessedAt": "2026-10-09",
    "useBasis": "Đối chiếu tài liệu Python chính thức về exception; phần giải thích và ví dụ của NexEdu được biên soạn độc lập, không sao chép tài liệu.",
    "language": "en"
  },
  {
    "id": "src.python-modules",
    "title": "Python Tutorial: Modules",
    "publisher": "Python Software Foundation",
    "url": "https://docs.python.org/3.14/tutorial/modules.html",
    "version": "Python 3.14.8; PSF License Version 2",
    "accessedAt": "2026-10-09",
    "useBasis": "Đối chiếu tài liệu Python chính thức về module và import; phần giải thích và ví dụ của NexEdu được biên soạn độc lập, không sao chép tài liệu.",
    "language": "en"
  },
  {
    "id": "src.python-typing",
    "title": "Python typing module",
    "publisher": "Python Software Foundation",
    "url": "https://docs.python.org/3.14/library/typing.html",
    "version": "Python 3.14.8; PSF License Version 2",
    "accessedAt": "2026-10-09",
    "useBasis": "Đối chiếu tài liệu Python chính thức về ngữ nghĩa type hint và công cụ liên quan; phần giải thích và ví dụ của NexEdu được biên soạn độc lập, không sao chép nội dung tài liệu.",
    "language": "en"
  },
  {
    "id": "src.pytorch",
    "title": "PyTorch: Optimizing Model Parameters",
    "publisher": "PyTorch contributors",
    "url": "https://docs.pytorch.org/tutorials/beginner/basics/optimization_tutorial.html",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.react",
    "title": "React Documentation: Learn",
    "publisher": "Meta Open Source",
    "url": "https://react.dev/learn",
    "version": "Learn page; no release shown in source record snapshot 2026-10-09",
    "accessedAt": "2026-10-09",
    "useBasis": "Đối chiếu tài liệu React chính thức về component, state và rendering; nội dung NexEdu được biên soạn độc lập. Cần ghim phiên bản React trước khi phát hành hướng dẫn phụ thuộc phiên bản.",
    "language": "en"
  },
  {
    "id": "src.spring",
    "title": "Spring Boot Reference Documentation",
    "publisher": "VMware Tanzu / Spring",
    "url": "https://docs.spring.io/spring-boot/reference/",
    "version": "Living reference; checked 2026-10-10",
    "accessedAt": "2026-10-10",
    "useBasis": "Tài liệu đối chiếu cấu hình và vòng đời ứng dụng Spring Boot; ví dụ của NexEdu được biên soạn độc lập.",
    "language": "en"
  },
  {
    "id": "src.sqlmodel",
    "title": "PostgreSQL 18: Data Definition and Constraints",
    "publisher": "PostgreSQL Global Development Group",
    "url": "https://www.postgresql.org/docs/18/ddl-constraints.html",
    "version": "PostgreSQL 18",
    "accessedAt": "2026-10-09",
    "useBasis": "Đối chiếu tài liệu PostgreSQL chính thức về ràng buộc quan hệ và hành vi schema; phần giải thích và ví dụ được biên soạn độc lập.",
    "language": "en"
  },
  {
    "id": "src.tcp-rfc9293",
    "title": "RFC 9293: Transmission Control Protocol (TCP)",
    "publisher": "Internet Engineering Task Force",
    "url": "https://www.rfc-editor.org/rfc/rfc9293.html",
    "version": "RFC 9293 (2022)",
    "accessedAt": "2026-10-10",
    "useBasis": "Tài liệu đối chiếu hành vi của giao thức TCP. Phần tóm lược được biên soạn độc lập, không sao chép nội dung RFC.",
    "language": "en"
  },
  {
    "id": "src.terraform",
    "title": "Terraform language documentation",
    "publisher": "HashiCorp",
    "url": "https://developer.hashicorp.com/terraform/language",
    "version": "Living documentation; checked 2026-10-10",
    "accessedAt": "2026-10-10",
    "useBasis": "Tài liệu đối chiếu cấu hình hạ tầng và state. Khái niệm của NexEdu được biên soạn độc lập, không phụ thuộc nhà cung cấp.",
    "language": "en"
  },
  {
    "id": "src.testing-syllabus-v4-0-1",
    "title": "ISTQB Certified Tester Foundation Level Syllabus v4.0.1",
    "publisher": "ISTQB",
    "url": "https://istqb.org/wp-content/uploads/2024/11/ISTQB_CTFL_Syllabus_v4.0.1.pdf",
    "version": "CTFL v4.0.1; direct PDF checked 2026-10-10",
    "accessedAt": "2026-10-10",
    "useBasis": "Đối chiếu trực tiếp thuật ngữ, kiểm thử dựa trên rủi ro và kiểm thử thăm dò trong CTFL v4.0.1. Nội dung và ví dụ của NexEdu được biên soạn độc lập; không sao chép syllabus.",
    "language": "en"
  },
  {
    "id": "src.tls-rfc8446",
    "title": "RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3",
    "publisher": "Internet Engineering Task Force",
    "url": "https://www.rfc-editor.org/rfc/rfc8446.html",
    "version": "RFC 8446 (2018)",
    "accessedAt": "2026-10-10",
    "useBasis": "Tài liệu đối chiếu giao thức TLS. Phần tóm lược được biên soạn độc lập, không sao chép nội dung RFC.",
    "language": "en"
  },
  {
    "id": "src.typescript",
    "title": "TypeScript Handbook: Narrowing",
    "publisher": "Microsoft",
    "url": "https://www.typescriptlang.org/docs/handbook/2/narrowing.html",
    "version": "Public content reviewed 2026-10-09; living material unless title specifies a release",
    "accessedAt": "2026-10-09",
    "useBasis": "Chỉ dùng làm liên kết tới tài liệu học tập bên ngoài. NexEdu không sao chép văn bản, ví dụ, phương tiện, phụ đề hay hình ảnh; tác giả nguồn vẫn giữ quyền. Liên kết này không hàm ý nguồn bảo trợ hoặc cho phép tái sử dụng tài sản.",
    "language": "en"
  },
  {
    "id": "src.typescript-generics",
    "title": "TypeScript Handbook: Generics",
    "publisher": "Microsoft",
    "url": "https://www.typescriptlang.org/docs/handbook/2/generics.html",
    "version": "Handbook page; no release shown in source record snapshot 2026-10-09",
    "accessedAt": "2026-10-09",
    "useBasis": "Đối chiếu tài liệu TypeScript chính thức về generic; phần giải thích và ví dụ của NexEdu được biên soạn độc lập, không sao chép nội dung handbook.",
    "language": "en"
  },
  {
    "id": "src.wcag",
    "title": "Web Content Accessibility Guidelines (WCAG) 2.2",
    "publisher": "W3C",
    "url": "https://www.w3.org/TR/WCAG22/",
    "version": "W3C Recommendation, 2023",
    "accessedAt": "2026-10-10",
    "useBasis": "Tài liệu tham chiếu các tiêu chí thành công về khả năng tiếp cận; phần tóm lược và ví dụ được biên soạn độc lập.",
    "language": "en"
  },
  {
    "id": "src.web-vitals",
    "title": "Web Vitals",
    "publisher": "Google",
    "url": "https://web.dev/articles/vitals?hl=en",
    "version": "Living guidance; checked 2026-10-10",
    "accessedAt": "2026-10-10",
    "useBasis": "Tài liệu đối chiếu định nghĩa chỉ số hiệu năng web và cách đo lường; phần phân tích của NexEdu được biên soạn độc lập.",
    "language": "en"
  },
  {
    "id": "database.microsoft.normalization",
    "title": "Description of database normalization basics",
    "publisher": "Microsoft Learn",
    "url": "https://learn.microsoft.com/en-us/previous-versions/troubleshoot/microsoft-365/microsoft-365-apps/access/database-normalization-description",
    "version": "2025-05-26",
    "accessedAt": "2026-10-11",
    "useBasis": "Browser inspected Description of normalization, first/second/third normal form, address redundancy example and third-normal-form EXCEPTION. Supports identity/relationships, update anomalies and redundancy maintenance; examples are Access-specific, principles are relational.",
    "language": "en"
  },
  {
    "id": "database.azure.data-modeling",
    "title": "Data modeling in Azure Cosmos DB",
    "publisher": "Microsoft Learn",
    "url": "https://learn.microsoft.com/en-us/azure/cosmos-db/nosql/modeling-data",
    "version": "Living documentation inspected 2026-10-11",
    "accessedAt": "2026-10-11",
    "useBasis": "Browser inspected embedding versus referencing, normalization/denormalization and hybrid models. Supports query/access tradeoffs and synchronization of duplicated data; Cosmos DB examples do not prescribe PostgreSQL storage design.",
    "language": "en"
  },
  {
    "id": "src.official.nist-defense-in-depth",
    "title": "NIST CSRC Glossary — Defense-in-Depth",
    "publisher": "National Institute of Standards and Technology, Computer Security Resource Center",
    "url": "https://csrc.nist.gov/glossary/term/defense_in_depth",
    "version": "NIST CSRC glossary; live entry inspected 2026-11-24",
    "accessedAt": "2026-11-24",
    "useBasis": "Definition of defense-in-depth as diverse barriers across multiple organizational layers; not a product or configuration recipe.",
    "language": "en"
  },
  {
    "id": "src.official.nist-security-glossary",
    "title": "NIST CSRC Glossary — Security (CIA properties)",
    "publisher": "National Institute of Standards and Technology, Computer Security Resource Center",
    "url": "https://csrc.nist.gov/glossary/term/security",
    "version": "NIST CSRC glossary; live entry inspected 2026-11-24",
    "accessedAt": "2026-11-24",
    "useBasis": "NISTIR 8074 Vol. 2 glossary entry describes confidentiality, integrity and availability properties; supports a high-level CIA summary, not implementation guidance.",
    "language": "en"
  },
  {
    "id": "src.official.owasp-attack-surface",
    "title": "Attack Surface Analysis Cheat Sheet",
    "publisher": "OWASP Cheat Sheet Series",
    "url": "https://cheatsheetseries.owasp.org/cheatsheets/Attack_Surface_Analysis_Cheat_Sheet.html",
    "version": "Living OWASP Cheat Sheet Series page; inspected 2026-11-24",
    "accessedAt": "2026-11-24",
    "useBasis": "Guidance for mapping application entry/exit paths, roles, data and protections; reviewing changes and reducing unused features/interfaces. Emphasizes external application attack and does not define CIA or Zero Trust.",
    "language": "en"
  },
  {
    "id": "src.cpp.core-guidelines",
    "title": "C++ Core Guidelines",
    "publisher": "C++ Core Guidelines / isocpp.org",
    "url": "https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines",
    "version": "Living document; page dated 2026-06-14, inspected 2026-11-24",
    "accessedAt": "2026-11-24",
    "useBasis": "Non-normative C++ guidance by Bjarne Stroustrup and Herb Sutter; directly supports RAII, smart-pointer ownership and Rule of Zero/Five guidance. Follow ISO C++ standard for language details.",
    "language": "en"
  },
  {
    "id": "src.cpp.wg21-working-draft",
    "title": "C++ Working Draft (WG21)",
    "publisher": "WG21 C++ Standards Committee working draft, hosted by eel.is",
    "url": "https://eel.is/c++draft/",
    "version": "Working draft generated 2026-08-23; not an ISO publication; inspected 2026-11-24",
    "accessedAt": "2026-11-24",
    "useBasis": "Clause-level reference for language and library semantics such as move/copy operations, smart pointers, lambdas and containers. The page warns it is an incomplete and incorrect early draft; do not use it as a normative ISO publication or as a source for design heuristics.",
    "language": "en"
  }
];
