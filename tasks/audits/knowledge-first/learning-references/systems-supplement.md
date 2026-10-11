# Systems Unit Supplementary References — 2026-10-09

This supplement records direct body inspection of selected references for missing Systems core ideas. Recommendations are link-only and limited to the concepts listed below; no resource is presented as covering a full Unit. The matching machine-readable inventory is [systems-supplement.json](./systems-supplement.json).

## Inspection method and limits

- Public HTTP page bodies and article headings/sections were inspected directly. No shared browser or Playwright was used for this supplement.
- The Kubernetes probe URL redirected to its current canonical page at `/docs/concepts/workloads/pods/probes/`; the canonical URL is recorded below. The Kubernetes version selector displayed v1.37 through v1.33 on 2026-10-09; links are living documentation, not pinned versions.
- All recommendations are link-only. No source prose, examples, code, diagrams, screenshots, or other content was copied. Check licensing before any future reproduction.
- Direct content inspection supports a scoped technical lookup, not human learning effectiveness. A reference supports only its stated core-idea mapping. Living pages should be rechecked before publication.

## Docker and Container Fundamentals

Use Docker's [Running containers](https://docs.docker.com/engine/containers/run/) for the `docker run` lifecycle, process/runtime options, ports, mounts, resource constraints, and privilege options (`docker.image`, `docker.runtime`, `docker.network`, `docker.security`). The article body and headings were inspected. It is a reference page, not a beginner sequence; it does not establish a complete security posture or backup strategy.

Use [Volumes](https://docs.docker.com/engine/storage/volumes/) for named and anonymous volume lifecycle, mount behavior, and backup/restore/migration operations (`docker.runtime`). This is Docker-specific behavior. A volume by itself is not a backup and does not establish application-consistent recovery.

Use [Rootless mode](https://docs.docker.com/engine/security/rootless/) for the specific privilege-reduction mechanism that runs both the daemon and containers as a non-root user (`docker.security`). The page distinguishes rootless mode from `userns-remap` and lists prerequisites. Treat it as one mitigation, not complete isolation.

Use [Build secrets](https://docs.docker.com/build/building/secrets/) for temporary secret mounts during image builds and the risk of putting credentials in build arguments or environment variables (`docker.build`, `docker.security`). Build-time secret handling is distinct from runtime secret management and does not cover the full secret lifecycle.

The existing Docker Build best-practices reference remains relevant to image inputs and reproducibility. These additional links fill narrower gaps in runtime mechanics, persistence, privilege reduction, and build credentials; none replaces independently authored Unit material.

## Kubernetes Fundamentals

Use Kubernetes [Service](https://kubernetes.io/docs/concepts/services-networking/service/) for stable logical endpoints over replaceable Pods, selector membership, EndpointSlices, DNS, and Service-type trade-offs (`k8s.service`, `k8s.workload`). The direct body and relevant sections were inspected. Cluster networking and load-balancer behavior depends on the environment; a Service type does not itself guarantee safe or public exposure.

Use [Liveness, Readiness, and Startup Probes](https://kubernetes.io/docs/concepts/workloads/pods/probes/) for the distinct roles of startup gating, liveness-triggered restart, and readiness-based traffic eligibility (`k8s.health`). The previously listed URL redirected to this canonical path. The page also describes probe mechanisms and configuration. Incorrect liveness checks can cause cascading failures; a probe is not proof of user-visible correctness.

Use [Resource Management for Pods and Containers](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/) for resource requests as scheduler input and limits as runtime-enforced constraints, including CPU throttling and memory-pressure termination (`k8s.resources`). Resource behavior varies by resource and cluster; these settings do not replace capacity measurement or application-specific tuning.

These are separate lookups for service discovery, health/traffic semantics, and scheduler/runtime resources. They are technical references rather than a beginner practice path.

## CI/CD Fundamentals

Use OWASP's [CI/CD Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/CI_CD_Security_Cheat_Sheet.html) for pipeline trust boundaries, permissions, secrets, third-party dependencies, integrity, and monitoring (`cicd.security`, `cicd.artifact`, `cicd.operations`). The article body and its relevant headings were inspected. Apply guidance to the selected provider's actual permission model; the checklist is not a universal mandate or a course for the entire CI/CD lifecycle.

Use Google SRE's [Canarying Releases](https://sre.google/workbook/canarying-releases/) for partial, time-limited exposure, comparison signals, blast radius, and evidence-based rollout or revert decisions (`cicd.release`, `cicd.operations`). The chapter body was inspected. Its examples assume representative production traffic, useful signals, and an operational rollback path; rollback may not safely reverse persistent state changes.

Use Martin Fowler's [Canary Release](https://martinfowler.com/bliki/CanaryRelease.html) as a short conceptual introduction to gradually routing traffic and monitoring before widening exposure (`cicd.release`). The article is dated 2014-06-25. Traffic rerouting depends on old-version compatibility and retained capacity, so pair it with current operational guardrails and migration compatibility.

These references fill pipeline security and staged-release gaps. Canary guidance does not establish that database or other persistent state can be rolled back safely.

## Observability and Performance Fundamentals

Use OpenTelemetry's [Signals](https://opentelemetry.io/docs/concepts/signals/) for the project's vocabulary for traces, metrics, logs, and baggage (`obs.signals`). The direct body was inspected; it described events and profiles as under development or proposal-stage at the observed date. This is OpenTelemetry-specific terminology, and that status may change. Pair it with the existing SRE monitoring reference for operational questions.

Use Google SRE's [Service Level Objectives](https://sre.google/sre-book/service-level-objectives/) for user-relevant indicators, measurable objectives, and error-budget decisions (`obs.objectives`, `cicd.operations`). The chapter body was inspected. Indicators, windows, and targets must reflect the service and its users; this chapter does not teach histogram implementation.

These two links address signal vocabulary and objective-setting separately. Neither covers the whole observability/performance Unit or replaces the existing monitoring material.

## Mapping limits

- Docker runtime mechanics, persistence, rootless operation, and build-secret handling are separate controls. Do not present them as a complete container-security guarantee.
- Kubernetes Service, probes, and resource management cover distinct concepts: discovery, health/traffic semantics, and scheduler/runtime resources.
- OWASP CI/CD material supports pipeline-specific trust controls. Canary references support staged-release decisions but do not prove persistent state can be reversed safely.
- OpenTelemetry Signals is OpenTelemetry-specific vocabulary. Google SRE SLO guidance is conceptual reliability practice, not a histogram implementation guide.
- Any human evidence required for publication or learning claims remains separate from this technical source review.
