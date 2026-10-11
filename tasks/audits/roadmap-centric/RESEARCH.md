> **HISTORICAL RESEARCH EVIDENCE — product recommendations superseded 2026-10-10.**
> [Master Plan duy nhất](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md) giữ observations này làm evidence theo ngày nhưng thay gate 28–32/40 bằng coverage từng roadmap/branch. Không coi recommendation trong body là active product authority hoặc chứng minh toàn bộ Role/Skill được hỗ trợ.

# Roadmap-centric model and bounded corpus research

Research date: **2026-10-10** (live roadmap.sh pages inspected in Playwright). This is product/model research only. It does not authorize implementation, roadmap publishing, human validation, or reuse of roadmap.sh prose/assets.

## Decision context

The target direction replaces the old mandatory `ROLE → SKILL → MODULE → UNIT` hierarchy. `ROLE_BASED` and `SKILL_BASED` are kinds of **Roadmap**; a canonical **Item** is a generic knowledge/content identity that can appear in one or more roadmap structures. A role roadmap is a curated view of the capabilities useful for that role. A skill roadmap is a focused view that can include language, runtime, tooling, and foundational Items together. A `MODULE` node is unnecessary when it only groups roadmap entries for display; represent roadmap-local groups as sections. Keep Items coherent and reusable, and do not turn every topic label, API, command, product, or assessment question into a canonical Item.

This follows the PO's current direction. `RESEARCH-MODELS.md`, `UNIT-GRANULARITY-RESEARCH.md`, and `learning-references/roadmap-research.md` are historical research evidence only. Their old four-tier recommendation is superseded; their source observations, granularity rubric, and verified reference links remain useful where compatible.

## Live roadmap.sh observations

I opened the live catalog and roadmap pages in Playwright, then inspected the public JSON used by the rendered roadmaps (for example `https://roadmap.sh/backend.json`, `https://roadmap.sh/java.json`). The browser observed successful responses for the catalog/page and these JSON endpoints on the research date. Roadmap JSON has a slug, `type` (`role` or `skill`), status, `updatedAt`, nodes, edges, related roadmap slugs, FAQ questions, and in some cases course metadata. The rendered graph is not a plain curriculum list: it includes `topic` and `subtopic` nodes plus title, section, label, paragraph, button, and layout/connector nodes.

| Live page | Roadmap.sh JSON type | Topic + subtopic count | Observed source update | What the page shows |
|---|---:|---:|---|---|
| [Backend](https://roadmap.sh/backend) | role | 155 | 2026-02-07 | Language alternatives, databases, APIs, testing, architecture, operations; optional and opinion labels are explicit. |
| [Frontend](https://roadmap.sh/frontend) | role | 120 | 2026-07-15 | Web platform, framework choices, performance, accessibility, and optional specializations. |
| [Full Stack](https://roadmap.sh/full-stack) | role | 37 | 2026-01-06 | A shorter project/checkpoint progression from static pages through full app, deployment, monitoring, and infrastructure. |
| [DevOps](https://roadmap.sh/devops) | role | 139 | 2026-07-29 | OS, networking, containers, cloud, CI/CD, configuration, observability, and many vendor alternatives. |
| [QA Engineer](https://roadmap.sh/qa) | role | 147 | 2026-03-30 | Testing concepts, test design, automation, performance/security/accessibility, and many tools. |
| [Data Engineer](https://roadmap.sh/data-engineer) | role | 184 | 2026-10-09 | Data lifecycle, storage, ingestion, modeling, SQL, distributed systems, quality, and operations. |
| [AI and Data Scientist](https://roadmap.sh/ai-data-scientist) | role | 10 | 2026-09-04 | High-level mathematics/statistics, EDA, ML/DL, MLOps, and AI engineering. |
| [AI Engineer](https://roadmap.sh/ai-engineer) | role | 189 | 2026-09-11 | LLM application work, retrieval, agents, safety, evaluation, observability, and provider/tool choices. |
| [Machine Learning](https://roadmap.sh/machine-learning) | role | 150 | 2026-06-17 | ML workflow, mathematics, models, validation, and deployment topics. |
| [Java](https://roadmap.sh/java) | skill | 88 | 2026-01-27 | Java language/runtime and ecosystem; Spring Boot is marked recommended among framework choices. |
| [Python](https://roadmap.sh/python) | skill | 87 | 2026-09-29 | Language, packages, testing, typing, files, and ecosystem. |
| [JavaScript](https://roadmap.sh/javascript) | skill | 126 | 2026-04-06 | Explicit beginner/intermediate/advanced labels; broad language and runtime topics. |
| [TypeScript](https://roadmap.sh/typescript) | skill | 93 | 2026-01-06 | Type system and ecosystem. |
| [SQL](https://roadmap.sh/sql) | skill | 113 | 2026-09-03 | Relational concepts through transactions, indexes, performance, and advanced features. |
| [Git and GitHub](https://roadmap.sh/git-github) | skill | 156 | 2026-09-03 | Git fundamentals, collaboration, history, recovery, GitHub features, and advanced tooling. `/git` is not a live roadmap; the observed slug is `git-github`. |
| [Docker](https://roadmap.sh/docker) | skill | 57 | 2026-02-26 | Containers, images, storage, security, Compose, and deployment choices. |
| [Kubernetes](https://roadmap.sh/kubernetes) | skill | 67 | 2026-09-23 | Workloads, networking, config, security, resources, operations, and advanced topics. |
| [React](https://roadmap.sh/react) | skill | 81 | 2026-09-07 | Components, rendering, hooks, routing, state, data, testing, and alternatives. |
| [Node.js](https://roadmap.sh/nodejs) | skill | 113 | 2026-01-06 | Runtime, packages, errors, async/event loop, files, APIs, testing, and operations. |
| [Spring Boot](https://roadmap.sh/spring-boot) | skill | 46 | 2026-03-17 | Configuration, DI, MVC, security, persistence, cloud integrations, and testing. |
| [Linux](https://roadmap.sh/linux) | skill | 102 | 2026-05-12 | Shell/files, processes, users, services, package management, storage, networking, and containers. |

The requested 13th skill area, **Networking**, has no independent `/networking` or `/computer-networking` roadmap at the tested slugs (both returned 404). Networking is nevertheless present in Backend, DevOps, Data Engineer, Linux, and Docker. Treat networking as a NexEdu skill Item/roadmap candidate supported by these role/skill sources and direct standards/docs; do not claim roadmap.sh has a dedicated Networking roadmap.

The catalog page advertised **96 roadmaps** in the “All Roadmaps” filter at access time. Do not confuse that directory count with the requested role set or with node counts above. The exact requested role set is Backend, Frontend, Full Stack, DevOps, QA, Data Engineer, and AI/ML (composed from AI/Data Scientist, AI Engineer, and ML evidence). Java is a skill roadmap, not an additional requested role.

### Relationship evidence and limits

- Backend's visible legend explicitly distinguishes `Alternative Option / Pick this or purple`, `Personal Recommendation / Opinion`, and `Order not strict / Learn anytime`. Java visibly says Spring Boot is recommended among framework choices. JavaScript and Node.js label beginner/intermediate/advanced topics. Full Stack labels projects/checkpoints. These are useful path semantics, not universal dependency claims.
- JSON stores edges as graph connections with solid/dashed visual styles; nodes can also have legend labels. A line or layout position alone does **not** establish a hard prerequisite. The dataset has no uniformly typed prerequisite relation across the inspected roadmaps.
- Backend's JSON has 23 `topic` and 132 `subtopic` nodes; Java's has 20 and 68. These counts include highly granular concepts, products, alternatives, and optional topics. Counting all nodes as NexEdu content would overstate both scope and learner obligation.
- `relatedRoadmaps` is discovery/navigation metadata, not proof that all related roadmaps are prerequisites or that Items are equivalent. Reuse requires comparing scope and learning outcomes.
- `courses` was empty in the inspected role/skill JSON samples. FAQ questions are page-level explanatory content, not lesson content. The roadmap nodes are primarily labels and graph metadata; the label is not a lesson body.

### Free, premium, progress, and navigation

The public roadmap pages and catalog were readable without signing in. Backend and Java pages showed “Join … others tracking their progress” and “Sign up free”; this supports the existence of account-based progress tracking, but anonymous viewing does not reveal all account behavior. Pages expose roadmap navigation, related-roadmap links, projects, FAQs, and AI Tutor entry points. The live [Premium page](https://roadmap.sh/premium) says the free tier has limited one-time AI/course/guide/roadmap/quiz allowances, while Pro unlocks unlimited AI features and hand-crafted lesson packs. At the observed page, the premium pack list included Internet, HTML, CSS, JavaScript, Node CLI, and Git packs; Linux and Docker packs were marked upcoming. Prices and feature limits are volatile observations, not product requirements.

The roadmap graph and outbound links are useful for discovery and breadth checks. They do not provide NexEdu-ready instruction by themselves. `learning-references/roadmap-research.md` records the checked repository license observation: roadmap.sh content/images are copyrighted and broader reuse requires consent. Reconfirm terms before any future use beyond linking. Do not copy prose, node descriptions, visual graph assets, or repository roadmap files.

### What a roadmap item opens

Clicking Backend `What is HTTP?`, Backend `Transactions`, SQL `JOINs`, and Java `Basic Syntax` opened an item drawer. Each drawer has a short roadmap.sh-authored summary, tabs/actions for `Resources` and `AI Tutor`, and visible `Learning`, `Done`, `Skip` status controls. I did not change a status or log in, so this verifies visible controls, not persistence or progress synchronization. Drawers list free third-party resources and promoted/premium course links; Java `Basic Syntax` also lists the official Dev.java lesson. Backend `Docker` opened the Docker skill roadmap in a new tab instead of the same drawer, which is evidence that item interaction behavior varies by node/link target.

The HTTP drawer shows an `Internet Fundamentals` Pro pack (6 lessons, 46 minutes) alongside free articles/videos and a promoted Scrimba course. The public pack page allows an anonymous outline preview: it marks the first two lessons `FREE`, previews the other four, and shows `Unlock with Pro`. The page describes the pack as premium. The displayed preview lesson URLs returned a `Not found` page when opened directly, so lesson bodies and anonymous access to those lesson routes are **not verified**. The general Premium page markets access to all lesson packs and other paid features; it is not proof of this pack's actual lesson-body accessibility. SQL `JOINs` and `Transactions` drawers list small external resources plus roadmap.sh/third-party paid course recommendations; these are not authored lesson bodies. See compact interaction and source-validation evidence in [`SOURCE-VALIDATION.json`](./SOURCE-VALIDATION.json).

## Recommended target semantics

1. **Roadmap kind lives on Roadmap.** `ROLE_BASED` and `SKILL_BASED` describe how to interpret the structure, not what an Item is. A Java skill roadmap may include Java language, JVM/runtime, build/test, SQL, Git, Spring, and backend context Items as appropriate.
2. **Items are generic and reusable.** Use a stable canonical Item identity with authored scope, outcomes, version/technology context, content, and references. Add the same Item to multiple Roadmaps only when its scope/outcomes remain coherent; put role-specific framing on the roadmap entry.
3. **Structure and relation are separate.** Roadmap-local entries identify parent/group and display position. Model meaningful edges with explicit relation semantics, such as `REQUIRES` (hard gate, only when justified), `RECOMMENDED_BEFORE` (guidance, no gate), `OPTIONAL`, and a named mutually exclusive `CHOICE_SET`. A section/group is containment for presentation. Do not infer a requirement from visual order, adjacency, or a source graph's solid/dashed line.
4. **Put conditionality on the roadmap entry/edge.** A skill may be required in one roadmap, optional in another, or one of several alternatives. Avoid global requiredness on a shared Item. If an alternative is a true one-of choice, represent the choice set as a single structure with explicit candidates, not multiple mandatory edges.
5. **Separate learning body from references.** Item body should be NexEdu-authored, explain a bounded practical capability, use examples and review questions as appropriate, and cite a direct source by publisher/URL/version or access date. A roadmap leaf, outbound chapter title, or official API page alone is discovery evidence, not evidence the Item is adequately taught.
6. **Keep provenance and freshness.** Store source roadmap URL, source slug, observed source revision/update time, retrieval date, and mapping rationale separately from authored Item content. Live roadmap.sh changes and `current`/`stable` docs URLs need periodic review.

For hard prerequisites, require an explicit curriculum decision plus a reason learners cannot successfully do the target without the prior capability. Otherwise use recommended order or optional grouping. Human review may later revise the mapping; technical source evidence does not prove actual learner usefulness.

## Bounded 70–80% coverage denominator

Do not use raw roadmap node count as the denominator: topic granularity is inconsistent and polluted by connector nodes, product alternatives, opinion, and optional depth. Use a fixed editorial checklist of **40 practical outcome families** distilled from the seven role roadmaps and 13 skill areas below. This is a bounded target corpus, not a claim to cover every roadmap, job description, or profession. Report coverage as `accepted families with a reviewed Item and direct learning references / 40`. A family counts covered only when an Item has an in/out-of-scope boundary, coherent learning outcome, authored learning body, and at least one checked direct learning source. A title match, placeholder, graph edge, vendor link, or unreviewed resource does not count.

| # | Outcome family | # | Outcome family |
|---:|---|---:|---|
| 1 | Programming foundations and problem decomposition | 21 | Containers and image lifecycle |
| 2 | Java language and core libraries | 22 | Container configuration, storage, and networking |
| 3 | Python language and core libraries | 23 | Kubernetes workloads and service networking |
| 4 | JavaScript language/runtime fundamentals | 24 | Kubernetes configuration, security, and operations |
| 5 | TypeScript type system and JS interop | 25 | Cloud and deployment fundamentals |
| 6 | Git version control and collaboration | 26 | Infrastructure as code and configuration management |
| 7 | Linux shell, files, processes, and permissions | 27 | Observability: logs, metrics, traces, and response |
| 8 | Computer networking, DNS, HTTP, and TLS | 28 | Data lifecycle and ingestion |
| 9 | Browser, HTML, CSS, and DOM platform | 29 | Data modeling and relational design |
| 10 | React components, state, and rendering | 30 | SQL querying, joins, nulls, and aggregation |
| 11 | Node.js runtime, async work, and packages | 31 | Transactions, integrity, indexes, and query plans |
| 12 | Java backend and Spring Boot application foundations | 32 | Data pipeline orchestration and quality |
| 13 | HTTP API design and error semantics | 33 | Distributed systems and data processing foundations |
| 14 | Authentication, authorization, and web security | 34 | Statistics, probability, and experimental reasoning |
| 15 | Automated testing and test design | 35 | Exploratory data analysis and visualization |
| 16 | Integration, contract, and end-to-end testing | 36 | Machine learning workflow and evaluation |
| 17 | Quality assurance, risk, and exploratory testing | 37 | Deep learning foundations |
| 18 | Frontend accessibility and responsive behavior | 38 | LLM application patterns and structured outputs |
| 19 | Frontend performance and delivery | 39 | Retrieval, embeddings, and grounding concepts |
| 20 | CI/CD and release workflow | 40 | AI safety, evaluation, and production monitoring |

A first coherent corpus should meet **28–32 / 40 (70–80%)**, with all seven requested role roadmaps navigable and core shared Items reusable. Keep the remaining families visible as explicitly uncovered/optional scope; do not hide them by changing the denominator. The 40 are outcome families, not a required 40 Items: coherent Items may cover closely related families together, but denominator accounting remains family-level and reviewers should cite which outcomes the Item actually teaches. Split a family across Items if the scope combines incompatible technologies or outcomes.

### Exclusions from the denominator

- Raw graph labels, line/connector/section/button nodes, navigational labels, FAQs, and community features.
- Product/provider/vendor alternatives (for example, selecting one cloud, database, test framework, AI provider, or vector database), unless a separately authorized product-specific track is later needed.
- Individual syntax tokens, command flags, API methods, library hooks, interview questions, quiz prompts, and every roadmap leaf as its own knowledge Item.
- Advanced specializations beyond the bounded outcomes above, such as service mesh products, every database family, multi-cloud provider mastery, every ML model, all LLM APIs, multi-agent frameworks, deep SRE/on-call practice, or a complete data scientist curriculum.
- Job market, salary, interview success, career outcomes, and claims of human usefulness or learning effectiveness.

## Direct learning references and evidence limits

The following reference candidates have destination-body evidence in the prior research docs, not just a roadmap label. They are suitable for linking and correctness review; author NexEdu explanations independently and retain version/access metadata.

| Families | Direct checked sources recorded in repo | Limits |
|---|---|---|
| Java, Spring, SQL | [Dev.java Learn](https://dev.java/learn/); [Java 21 Object API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html); [Spring Data JPA transactions](https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html); [Spring Boot 3.5 requirements](https://docs.spring.io/spring-boot/3.5/system-requirements.html); PostgreSQL 18 joins and transactions at [tutorial-join](https://www.postgresql.org/docs/18/tutorial-join.html) and [tutorial-transactions](https://www.postgresql.org/docs/18/tutorial-transactions.html). | Framework docs are version-sensitive. PostgreSQL documentation is authoritative for PostgreSQL behavior, not portable SQL. Spring Boot's unversioned current docs may describe a different major version. |
| Python | [Python 3.14 tutorial](https://docs.python.org/3.14/tutorial/); [errors and exceptions](https://docs.python.org/3.14/tutorial/errors.html#exceptions); [unittest](https://docs.python.org/3.14/library/unittest.html). | Python docs target the cited version; examples may have separate licensing terms. Link-only use is safest absent content adaptation review. |
| Browser and accessibility | [web.dev accessibility](https://web.dev/accessibility/); MDN/WHATWG/WAI references are listed in [`roadmap-research.md`](../knowledge-first/learning-references/roadmap-research.md). | web.dev is an overview/supplement; use standards and browser documentation for normative behavior. |
| HTTP and networking | [RFC 9110 method semantics](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2) and [status codes](https://www.rfc-editor.org/rfc/rfc9110.html#section-15), plus MDN HTTP overview in [`roadmap-research.md`](../knowledge-first/learning-references/roadmap-research.md). | RFC is normative protocol text, not introductory teaching. Do not treat one roadmap node's external links as verified unless the actual destination body was opened. |
| Docker and Kubernetes | The prior research checked Docker's official task tutorial and official Kubernetes concepts/tutorials. | Pin documentation version/date and inspect destination body before recommendation; roadmap topic links can be tool-specific and may change. |
| AI/data | [OpenIntro Statistics book page](https://www.openintro.org/book/os/) was opened; it presents a free book, learning objectives, and accessible formats. | The landing page is not proof every chapter fits an Item. License requires attribution/share-alike for adapted content; link-only use does not copy text. |

The prior research marks Cloudflare's HTTP explainer as blocked (403) in that pass and Real Python as bot-verified (403); neither is treated here as lesson evidence. English-language pages were verified; that research found no Vietnamese lesson body through these roadmap links. Do not call linked videos “verified lessons” based only on title/chapter metadata.

The additional direct-source pass returned HTTP 200 with inspectable page bodies for Pro Git, man7 Linux `ip(7)` and `resolv.conf(5)`, DNS RFC 1034/1035, MDN JavaScript Guide, TypeScript Handbook, WHATWG HTML Standard, MDN CSS Guides, and the Node.js API index. These sources validate that direct references exist and cover the named technical domains; they do not by themselves validate a complete NexEdu learning Item. GNU Bash manual returned HTTP 200 and exposed manual content, but browser readiness was incomplete in that pass; treat it as provisional until rechecked. Full URLs, titles, response status, and body support notes are in `SOURCE-VALIDATION.json`.

## Scope recommendation for dataset work

Use **7 `ROLE_BASED` Roadmaps + 13 `SKILL_BASED` Roadmaps** as the initial navigation spine:

- Roles: Backend, Frontend, Full Stack, DevOps, QA, Data Engineer, AI/ML Engineer.
- Skills: Java, Python, JavaScript, TypeScript, SQL, Git/GitHub, Linux, Networking, React, Node.js, Spring Boot, Docker, Kubernetes.

The source evidence for AI/ML role composition draws on three distinct roadmap.sh role pages (AI and Data Scientist, AI Engineer, Machine Learning); keep the NexEdu AI/ML role roadmap focused on product scope instead of copying all three graphs. Include Java as a skill path within Backend/AI where relevant, not an extra role unless separately authorized. Deduplicate Items by matching scope and outcomes, not title alone. The bounded coverage checklist is the acceptance denominator; roadmap.sh's much larger topic counts are discovery material only.

Research source files used: [`RESEARCH-MODELS.md`](../knowledge-first/RESEARCH-MODELS.md), [`UNIT-GRANULARITY-RESEARCH.md`](../knowledge-first/UNIT-GRANULARITY-RESEARCH.md), and [`learning-references/roadmap-research.md`](../knowledge-first/learning-references/roadmap-research.md). Historical architectural recommendations in those documents are superseded as described above.
