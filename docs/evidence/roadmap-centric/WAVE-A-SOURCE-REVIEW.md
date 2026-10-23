# Wave A source review

**Checked:** 2026-10-10  
**Purpose:** source handoff for R1.3 Wave A content drafting. This is not a corpus, coverage acceptance, independent editorial review, or human validation.

## Scope and method

Wave A follows `docs/roadmap/MASTER-PRODUCT-PLAN.md` §§6.2–6.4 and R1.3 in §10: Backend offered Java/Spring Boot/PostgreSQL branch, plus Java, Spring Boot, SQL, Git/GitHub, and Networking. The six roadmaps below are external breadth/depth benchmarks, not NexEdu publication status. Public roadmap pages were read in an isolated browser; topic labels and the rendered text were inspected. Counts and update dates below came from the same-day public roadmap JSON observed during this research pass. Roadmap data is mutable; this artifact is a dated observation, not an immutable upstream snapshot.

Direct learning/reference sources were opened and the listed page sections were inspected. `suitable` means the direct page can support a specific source use stated below; it does not mean every section is beginner-friendly or proves learning effectiveness. RFCs and language/framework references are technical references, not beginner lessons. A candidate whose page body or relevant section was not inspected is marked `PENDING` in the TypeScript export and must not be treated as an accepted resource. HTTP status alone is not source suitability evidence.

The existing dated `SOURCE-VALIDATION.json` and `RESOURCE-DESTINATIONS.json` remain useful historical observations for legacy topics, but are not silently promoted to this handoff's fresh suitability checks. The former itself records a Cloudflare HTTP resource as unverified after a 403; the new direct checks below are independent.

## Benchmark snapshots

| ID | Benchmark | Updated in observed roadmap data | Nodes | Observed content shape and useful labels | Limits for Wave A |
|---|---|---:|---:|---|---|
| `roadmap.backend` | [Backend](https://roadmap.sh/backend) | 2026-02-07 | 155 | Language choices; Git and repository hosting; relational/NoSQL databases, normalization, ACID, failure modes, transactions, indexes, APIs, caching, security, testing, CI/CD, queues, web servers, scaling, telemetry, and resilience. The page visibly labels alternatives/opinion and “learn anytime.” | Broad role map; several nodes are tools or subtopics. Edges/order are not automatically prerequisites. Use to bootstrap breadth and candidates, not to claim each node is a lesson or every technology is required. |
| `roadmap.java` | [Java](https://roadmap.sh/java) | 2026-01-27 | 88 | Basics/syntax, types/control flow, OOP, collections/generics, exceptions, Spring recommendation, Maven/Gradle/Bazel, DI, I/O, concurrency/threads/virtual threads, memory model, streams, database access, logging, JUnit/testing, JDBC. | Explicitly says it intentionally omits general backend topics. Several ecosystem nodes are alternatives; do not flatten them into one required stack. |
| `roadmap.spring_boot` | [Spring Boot](https://roadmap.sh/spring-boot) | 2026-03-17 | 46 | Configuration, DI/IoC/AOP, MVC, validation-adjacent web concepts, security/authentication/authorization/OAuth/JWT, starters/autoconfiguration, Actuator, persistence/JPA/transactions, testing, and ecosystem links. | Includes neighboring Spring Cloud, MongoDB, JSP, and architecture tracks beyond the selected Java/Spring Boot/PostgreSQL minimum. Exact framework practices must come from pinned Spring docs. |
| `roadmap.sql` | [SQL](https://roadmap.sh/sql) | 2026-09-03 | 113 | Relational concepts; SELECT and DML/DDL; constraints; joins; aggregation; subqueries; indexes; optimization; transactions/isolation; integrity/security; recursive queries, CTEs, window functions. | Its diagram mixes general SQL with PostgreSQL and other dialect/tool names. Wave A hands on PostgreSQL 18; label syntax/behavior as dialect-specific when applicable. |
| `roadmap.git_github` | [Git & GitHub](https://roadmap.sh/git-github) | 2026-09-03 | 156 | Working tree/index/commits; branches/merge; remotes; GitHub collaboration and pull requests; conflicts; rebase/cherry-pick; undo/reset/revert; reflog/history; tags/releases; ignore rules; team workflow. | Git semantics and GitHub product workflows are distinct. Advanced labels such as `filter-branch` or force push need current safety guidance, not command-list copying. |
| `roadmap.computer_science` | [Computer Science](https://roadmap.sh/computer-science) | 2026-09-07 | 188 | Broad CS curriculum with data structures, algorithms, memory/encoding, and network-related topics including TCP/IP, DNS, HTTP, and TLS in the full observed node data. | Not a Networking roadmap and not a dedicated benchmark for the Networking minimum. Treat as breadth reference alongside Backend; do not claim it validates IP subnetting, routing/NAT, proxies/LB, or practical diagnosis. No separate Networking roadmap was present in the inspected roadmap.sh catalog. |

The roadmaps render 2026 “step by step” descriptions; currentness of their framing does not make their content authoritative. For all six, use labels as topic candidates and preserve visible distinctions between required-seeming core, alternatives, optional tracks, and learn-anytime labels. The graph and visual order do not establish hard prerequisite semantics.

## Source handoff by scope

The historical handoff named `scripts/roadmap-centric/wave-a-sources.ts`, which is absent from the checked-in consolidation baseline. The current authored registry is [data/canonical/sources/sources.ts](../../../data/canonical/sources/sources.ts); dated source-check measurements remain in [SOURCE-VALIDATION.json](SOURCE-VALIDATION.json). The current registry does not reconstruct the missing historical file or prove its exact bytes. Cite source IDs rather than copy source prose.

### Backend — Java / Spring Boot / PostgreSQL

Use the Java sources for language/runtime fundamentals and the Spring 4.1.1 reference for configuration, web, security, persistence, tests, Actuator, packaging, and deployment concepts. Use PostgreSQL 18 docs for SQL/data modeling, joins/aggregation, constraints, transactions/isolation, and query-plan interpretation. OWASP REST guidance supports endpoint security, authorization, validation, error handling, and HTTP security practices. These pages do not alone cover every Backend outcome: cache invalidation, queues/idempotency, CI, request pagination, and distributed failure diagnosis remain `PENDING` direct-source inspection in the export.

Backend authors must connect these references into an independently written application path: validate a request, enforce owner authorization, persist transactionally, test the behavior, and diagnose failure. Do not infer that Java, Spring Boot, or PostgreSQL is the only reasonable backend stack; it is the one Wave A offers. Do not treat an API/security checklist as a complete design method.

### Java

Dev.java's current Basics page directly teaches variables, primitive types, arrays, `var`, operators, statements, and control flow, but declares no target Java release. Oracle Java SE 25 Language Specification and `java.util` / `java.util.concurrent` references are pinned technical references for syntax, collections, and concurrency APIs. Maven's “Maven in 5 Minutes,” Gradle's current Getting Started guide, and JUnit 6.1.3 docs provide direct tool/testing starts; they are different build/test ecosystems, not a required triple. Concurrency, I/O, exceptions, JVM memory/debugging, and testing should be split into coherent outcomes rather than covered by a single “Java” catch-all.

### Spring Boot

Pin the implementation examples to Spring Boot **4.1.1** and inspect versioned `4.1` docs. A previously opened Spring Boot 4.0 page advertised 4.1.1 as latest stable and is retained only as a version-change note; do not use unversioned `/reference/` or `/4.0/` pages to assert 4.1.1 behavior. Spring Data JPA's reference identifies 4.1.1 and documents transaction behavior; Spring Boot docs are needed for configuration, auto-configuration, MVC/validation/errors, security, tests, Actuator, and deployment. Spring Cloud and non-PostgreSQL data stores seen on roadmap.sh are outside this offered scope unless separately manifested.

### SQL / PostgreSQL

PostgreSQL 18.6 documentation is the dialect-specific implementation source. The inspected tutorial and direct chapters cover introductory SQL, joins, transaction isolation, and `EXPLAIN`; additional direct pages cover aggregation, constraints, DML/DDL, windows/CTEs, parameterized SQL, and migration behavior. Do not claim PostgreSQL docs establish portable SQL semantics or use query-plan examples as universal performance prescriptions. Null behavior, joins, aggregates, subqueries/CTEs/windows, keys/constraints, transactions, indexes/plans, injection/parameterization, and migration basics need distinct observable outcomes.

### Git & GitHub

Pro Git 2nd edition is a free, readable Git book whose observed chapter covers rebasing and shared-history risks; its 2014 edition is useful for durable concepts, not current GitHub UI. The Git `reflog` manual page is a precise command reference (page identified as last updated for Git 2.51.1) for local reference-history recovery. GitHub's current pull-request docs support platform workflow (creating/reviewing/merging, forks, conflicts), not Git object/branch semantics. Teach reset/revert/rebase/reflog recovery with verification and shared-history safety; cover tags and ignore/secrets separately.

### Networking

The minimum is layers, IP addressing/subnets/routes/NAT, ports and TCP/UDP, DNS/caching, HTTP semantics and HTTP/1.1–3, TLS/certificates, proxies/load balancing, connection diagnosis, and basic network security. Use standards as authority for exact protocol behavior and a directly read accessible source for the explanation. RFCs are primary technical references, not beginner lessons. A request trace should help distinguish DNS lookup, connection/routing, TLS negotiation, HTTP response, and proxy/load-balancer behavior; no roadmap edge supplies that explanation.

**Direct accessible networking sources:** `PENDING`. The first Cloudflare Learning Center attempts displayed anti-bot “Just a moment” pages in Chrome; they are not accepted on that evidence. MDN HTTP Overview loaded, but it alone does not cover the whole minimum. See the export for source-by-source status. The RFC candidates are likewise `PENDING` until their pages and relevant sections are inspected in this pass.

## Limitations and handoff status

- The inspected roadmap labels and counts are dated snapshots from mutable sources. This is not a source license, benchmark endorsement, or proof that roadmap.sh prose/assets may be republished.
- Direct official documents are technical evidence; where they are terse/API-oriented, draft accessible Vietnamese core explanations independently and retain version/dialect limits.
- A reachable page or title is insufficient. Only `SUITABLE` records with inspected body sections may be handed to the corpus author as accepted direct resource candidates; `REFERENCE_ONLY` sources supplement explanations, and `PENDING` records are not accepted.
- This artifact records source evidence only. It does not claim six manifests complete, content READY, candidate coverage ACCEPTED, review PASS, human validation, learning effectiveness, or release rights clearance.
