> **HISTORICAL AUDIT / REGISTER ONLY - final reconciliation 2026-10-10.**
> Current product direction, phase dependencies and next work package are defined only in [NexEdu Master Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md). Old authority/status/model/backlog statements below describe their dated scope; do not resume them. Historical technical findings, acceptance limitations and closure evidence are preserved.

# Canonical Knowledge Dataset — Independent Technical Review

**Review date:** 2026-10-09  
**Reviewed artifact:** `scripts/knowledge-foundation/dataset.ts` (authored draft)  
**Review status:** **Internal bounded technical editorial acceptance: all 22 Units listed below, canonical JSON SHA-256 `5d33ef1ba5b0b9a727b7dbd50c55cf8c8b4aa1994ba04b3a4f70d846c6f47c0f`.** The four source-to-claim gaps identified in the first pass are corrected. This disposition covers only this exact dataset snapshot; it is not human/editorial-owner endorsement, learning-effectiveness evidence, or publication authorization. Public release remains a separate Admin review/publish action.

## Scope and method

- Read all 22 Unit definitions, their scope boundaries and core-idea headings, and all 177 review prompts and answers. Most Units have eight questions; Java has nine after a control-flow question was added. Question count is treated as coverage guidance, not a quota.
- Reviewed the required tracks directly: Java, Go, Python, TypeScript, C#/.NET, SQL, software testing, Docker, classical ML, deep learning, and LLM applications. Also inspected the other included Unit families for coherence and obvious technical contradictions.
- Checked all 33 URLs in the first review snapshot and the five subsequently added Go/Python URLs with read-only HTTPS requests on 2026-10-09. All 38 returned HTTP 200 after redirects; final pages and titles were checked. This establishes reachability and page identity, not line-by-line endorsement of every claim on those pages.
- Compared the content against established language/database/runtime behavior and the linked official sources. Source snippets are illustrative fragments, not claimed to be compiled or executed. No source prose or examples were copied into this review or the dataset.
- This reviewer process could not run `pnpm.cmd exec tsx`: it failed before loading project code with `uv_os_get_passwd returned ENOMEM`. The dataset author reports that dataset tests and shared integrity preflight pass. The executing agent owns fresh technical test evidence; this is a read-only editorial inspection.

## Content findings

The first review found and the author corrected these technical issues:

1. **SQL set versus bag semantics:** SQL tables and query results may contain duplicates; the Unit now distinguishes the relational model's set semantics from ordinary SQL bag/multiset behavior.
2. **Go slice ownership:** A full-slice expression caps append capacity but still aliases the backing array. The Unit now says an explicit copy is needed for independent storage.
3. **Java foundation coverage:** The Unit promised ordinary control flow but had no example or question. A branch-and-loop example and review question now cover the stated scope.
4. **Graph preflight conflict:** `Requires` had optional/alternative metadata that the shared validator rejects. Optional choices and technology track alternatives now live on `Contains` memberships; prerequisite edges remain required relationships.

The current core ideas and answer keys are technically coherent at the level claimed by their scopes. The explanations appropriately avoid presenting static typing, passing tests, model output, container isolation, scaling, or offline evaluation as proof of broader guarantees. Examples are fragments where stated, not compiled artifacts. Review answers correctly qualify context-sensitive choices such as SQL isolation, HTTP idempotency, ML threshold selection, and cloud responsibility boundaries.

### Per-Unit disposition

All 22 Units received technical editorial review of their scope, core-idea claims and review answers. The first independent review found no remaining factual P1/P2 issue in the authored claims/answers after corrections. The author then attached the missing official references to the relevant claims and the updated URLs were checked. This exact snapshot contains 54 nodes (22 Units, 9 Roles, 10 Skills, 13 Modules), 97 relationships, 110 core ideas, 177 unique review questions, and 38 sources. The earlier 20-Unit estimate was incorrect; the reviewed snapshot contains 22 Unit records.

| Unit ID | Internal technical disposition | Source evidence / reviewed scope |
|---|---|---|
| `unit.java-fundamentals` | Accepted for this snapshot | `src.java` and `src.java-api` support language and library claims. |
| `unit.go-fundamentals` | Accepted for this snapshot | `src.go`, `src.go-modules`, and `src.go-fmt` support the stated foundation claims; no target-version compatibility guarantee is made. |
| `unit.python-fundamentals` | Accepted for this snapshot | `src.python`, `src.python-errors`, `src.python-controlflow`, `src.python-modules`, and `src.python-typing` support the stated language claims. |
| `unit.typescript-fundamentals` | Accepted for this snapshot | `src.typescript` and `src.typescript-generics` support narrowing and generic claims. |
| `unit.csharp-dotnet-fundamentals` | Accepted for this snapshot | Microsoft Learn reference; no framework compatibility matrix is asserted. |
| `unit.web-platform-fundamentals` | Accepted for this snapshot | `src.mdn` and standards-oriented references support browser-platform scope. |
| `unit.react-fundamentals` | Accepted for this snapshot | `src.react` supports framework examples; no React release compatibility matrix is asserted. |
| `unit.nodejs-backend-fundamentals` | Accepted for this snapshot | `src.node` supports runtime scope; Node.js LTS compatibility is not asserted. |
| `unit.http-api-fundamentals` | Accepted for this snapshot | `src.http` is the standards reference for HTTP semantics. |
| `unit.sql` | Accepted for this snapshot | `src.postgres` and related database references support SQL scope; dialect differences are qualified. |
| `unit.data-modeling-fundamentals` | Accepted for this snapshot | Relational/database references support modeling and integrity claims. |
| `unit.software-testing` | Accepted for this snapshot | `src.testing` is a scope/vocabulary cross-check only; no syllabus text or certification equivalence is asserted. |
| `unit.software-security-fundamentals` | Accepted for this snapshot | `src.owasp` points to Top 10:2025; source content is not reproduced. |
| `unit.docker` | Accepted for this snapshot | `src.docker` and `src.cncf` support container scope; no moving-branch text is copied. |
| `unit.cloud-fundamentals` | Accepted for this snapshot | `src.aws_well` and `src.cncf` are reference context; NexEdu claims are provider-neutral and independently authored. |
| `unit.cicd-fundamentals` | Accepted for this snapshot | Git, Docker, security, and reliability references support the stated delivery concepts. |
| `unit.kubernetes-fundamentals` | Accepted for this snapshot | Official Kubernetes concepts reference; release-specific behavior is outside the claims reviewed. |
| `unit.data-engineering-fundamentals` | Accepted for this snapshot | Official SQL, Python, and data-system references support pipeline concepts. |
| `unit.machine-learning-fundamentals` | Accepted for this snapshot | `src.ml` supports model/evaluation concepts; version-specific API behavior is not claimed. |
| `unit.deep-learning-fundamentals` | Accepted for this snapshot | `src.pytorch` is an implementation reference; version-specific APIs are outside reviewed claims. |
| `unit.llm-applications` | Accepted for this snapshot | `src.hf`, `src.openai`, and `src.nist_ai` support bounded concepts; vendor APIs are examples, not vendor-neutral canonical authority. |
| `unit.observability-performance-fundamentals` | Accepted for this snapshot | Reliability and cloud references support operational signal and diagnosis concepts. |

Source records capture identity and access date; some official documentation endpoints are living pages and do not expose a release identifier. That is sufficient provenance for the independently authored, vendor-neutral conceptual claims reviewed here. Before expanding a Unit with claims promising behavior for a named compiler, runtime, framework, API, certification syllabus, or repository revision, pin that target and re-review the claim. `src.cncf` is a moving `main` URL used as vocabulary context only; no branch content is copied. `src.owasp` records Top 10:2025.

No other P1/P2 content error remained in this bounded technical review. No claim is made about pedagogical effectiveness, completeness for every employer/role, or human editorial approval.

## Source reachability and observed page metadata

All 38 dataset URLs were checked by the author on 2026-10-09; the 33 first-pass URLs and five added Go/Python URLs returned HTTP 200, and final pages/titles were checked. Versions below are what the captured pages exposed. Reachability and a dated source record establish provenance, not a license grant or line-by-line proof of every claim.

| Source ID | Final URL / observed page | Observed version or limit |
|---|---|---|
| `src.esco` | `https://esco.ec.europa.eu/en/use-esco` — Use ESCO | ESCO v1.2.1; footer says Release v6.0.0, updated 2025-12-10; Linked Open Data and CSV/ODS/SKOS-RDF/API access |
| `src.esco-rights` | `https://commission.europa.eu/legal-notice_en` — Legal notice | EU-owned website content generally CC BY 4.0 unless individually marked; attribution and change indication required; linked third-party material may have separate rights |
| `src.onet` | `https://www.onetcenter.org/database.html` — O*NET Database | O*NET 31.0; formats include CSV/Excel/JSON/Turtle |
| `src.onet-rights` | `https://www.onetcenter.org/license_db.html` — O*NET 31.0 Database Content License | CC BY 4.0 for covered database content; attribute USDOL/ETA, identify edits, no endorsement; exceptions/trademark boundaries apply |
| `src.acm` | `https://csed.acm.org/final-report/` — CS2023 – The Final Report | CS2023 final report page; exact ACM Knowledge Model PDF is also recorded in `UNIT-GRANULARITY-RESEARCH.md`. ACM reuse terms were not verified in this review; citation/paraphrase only, no copied taxonomy/prose |
| `src.python` | `https://docs.python.org/3.14/tutorial/datastructures.html` — 5. Data Structures | Python 3.14.8 documentation; PSF License Version 2; code examples may have separate Zero Clause BSD terms |
| `src.python-errors` | `https://docs.python.org/3.14/tutorial/errors.html` — 8. Errors and Exceptions | Python 3.14.8 documentation; PSF License Version 2 |
| `src.python-controlflow` | `https://docs.python.org/3.14/tutorial/controlflow.html` — More Control Flow Tools | Python 3.14.8 documentation; PSF License Version 2 |
| `src.python-modules` | `https://docs.python.org/3.14/tutorial/modules.html` — Modules | Python 3.14.8 documentation; PSF License Version 2 |
| `src.python-typing` | `https://docs.python.org/3.14/library/typing.html` — typing — Support for type hints | Python 3.14.8 documentation; PSF License Version 2 |
| `src.java` | `https://docs.oracle.com/javase/specs/jls/se21/html/` — Java Language Specification | Java SE 21; Oracle notice reserves rights |
| `src.java-api` | `https://docs.oracle.com/en/java/javase/21/docs/api/index.html` — Java SE 21 API Specification | Java SE 21; Oracle notice reserves rights |
| `src.go` | `https://go.dev/ref/spec` — The Go Programming Language Specification | Official current specification page checked 2026-10-09; source does not display a release identifier |
| `src.go-modules` | `https://go.dev/doc/modules` — Managing dependencies | Official Go modules documentation checked 2026-10-09; living page |
| `src.go-fmt` | `https://pkg.go.dev/fmt` — fmt package | Official Go API documentation checked 2026-10-09; version not displayed in captured source record |
| `src.typescript` | `https://www.typescriptlang.org/docs/handbook/2/narrowing.html` — TypeScript: Documentation – Narrowing | Handbook page last modified 2026-10-05; compiler release not identified |
| `src.typescript-generics` | `https://www.typescriptlang.org/docs/handbook/2/generics.html` — TypeScript: Documentation – Generics | Handbook page last modified 2026-10-05; compiler release not identified |
| `src.node` | `https://nodejs.org/en/learn` — Learn Node.js | Page checked 2026-10-09; no Node.js major version identified on the landing page |
| `src.dotnet` | `https://learn.microsoft.com/en-us/dotnet/csharp/tour-of-csharp/` — A tour of C# | Microsoft Learn updated 2026-10-08; page lists C# 14 among current topics; target framework is not pinned |
| `src.mdn` | `https://developer.mozilla.org/en-US/docs/Learn_web_development` — Learn web development | MDN page updated 2026-10-09; web standards evolve independently of this page |
| `src.react` | `https://react.dev/learn` — Quick Start | Current React Learn page; no framework version identified |
| `src.http` | `https://www.rfc-editor.org/rfc/rfc9110` — RFC 9110: HTTP Semantics | RFC 9110 (2022) |
| `src.postgres` | `https://www.postgresql.org/docs/18/tutorial.html` — PostgreSQL 18 Tutorial | PostgreSQL 18 |
| `src.sqlite` | `https://www.sqlite.org/docs.html` — SQLite Documentation | Landing page updated 2026-09-11; no SQLite release identified |
| `src.testing` | `https://istqb.org/certifications/certified-tester-foundation-level/` — Certified Tester Foundation Level | ISTQB page checked 2026-10-09; syllabus version not pinned; scope/vocabulary cross-check only |
| `src.owasp` | `https://owasp.org/projects/top-ten` — OWASP Top 10 | Dataset records OWASP Top 10:2025 |
| `src.docker` | `https://docs.docker.com/get-started/` — Get started | Docker Docs page updated 2026-10-09; no product release pinned |
| `src.k8s` | `https://kubernetes.io/docs/concepts/` — Concepts | Kubernetes Concepts landing page; no Kubernetes release pinned |
| `src.aws_well` | `https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html` — AWS Well-Architected Framework | Living framework URL; page updated 2026-10-09; no numbered edition captured |
| `src.cncf` | `https://github.com/cncf/toc/blob/main/DEFINITION.md` — toc/DEFINITION.md at main | Moving `main` branch observed 2026-10-09; vocabulary cross-check only, no text copied |
| `src.git` | `https://git-scm.com/book/en/v2` — Pro Git | Online second edition; page updated 2026-10-08 |
| `src.ml` | `https://scikit-learn.org/stable/user_guide.html` — User Guide | Page identified scikit-learn 1.9.1 when checked; `/stable/` is a moving alias |
| `src.pytorch` | `https://pytorch.org/tutorials/` — PyTorch Tutorials | Page checked 2026-10-09; release not shown in source record |
| `src.hf` | `https://huggingface.co/learn/llm-course/chapter1/1` — Introduction | Course page reachable; no release/version identifier captured; verify its license before reusing course artifacts |
| `src.openai` | `https://developers.openai.com/api/docs/guides/text` — Text generation | Guide updated 2026-10-09; vendor API guide is implementation reference, not the canonical basis for vendor-neutral claims |
| `src.nist_ai` | `https://www.nist.gov/itl/ai-risk-management-framework` — AI Risk Management Framework | AI RMF 1.0 (2023) |
| `src.sqlmodel` | `https://www.postgresql.org/docs/18/ddl-constraints.html` — PostgreSQL 18: Constraints | PostgreSQL 18 |
| `src.perf` | `https://sre.google/sre-book/monitoring-distributed-systems/` — Google SRE Book | Online SRE book; the captured page title did not establish a distinct edition |

## Publication disposition

- This review accepts the exact hashed dataset for internal technical editorial readiness. It does not change lifecycle state or publish content. The authorized Admin review/publish workflow is separate and remains required before public availability.
- Reachability is not a license grant. The current dataset states that content/examples are independently authored and source pages are linked rather than reproduced. Keep that boundary; where any source text/example is later reused, verify its exact license and retain required attribution separately.
- ESCO and O*NET are reference frameworks only in this dataset; no occupation rows, skills records, or descriptions were imported. Their licensing notices are recorded for a possible future, separately reviewed crosswalk.
- This is not human expert-panel endorsement, learner validation, learning-effectiveness evidence, or an Admin publish decision. Technical acceptance does not require PO participants; any separately specified human validation remains distinct.
