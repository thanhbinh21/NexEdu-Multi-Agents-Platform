# Systems Unit Learning References — Research Notes

Research date: 2026-10-09. Scope: HTTP API Fundamentals, Software Security Fundamentals, Docker and Container Fundamentals, Kubernetes Fundamentals, Cloud Computing Fundamentals, CI/CD Fundamentals, and Observability and Performance Fundamentals.

This is a link-selection audit, not a content import. Recommendations are link-only. No source prose, transcript, diagram, code, slide, or course artifact was copied into NexEdu. The corresponding machine-readable candidate inventory is [systems-research.json](./systems-research.json).

## Inspection method and limits

- Opened public YouTube search and watch pages over read-only HTTP. Recorded actual title, creator, duration, creator-provided description, and timestamps where present. Looked up public timed-text captions for candidate videos; the caption endpoint returned HTTP 200 with an empty body. No shared browser or Playwright was used. Therefore video speech, demonstrations, and factual accuracy remain unverified unless explicitly rejected for misleading wording visible in the creator description.
- Opened official documentation pages over read-only HTTP and checked titles and the relevant section/task navigation. Official docs were cross-checked against the current Unit scope. A precise deep link is preferred to a product or taxonomy home page.
- “Accepted” in the JSON means directly opened and useful for a bounded lookup. It does not establish learning effectiveness or make the linked source canonical content. Video “pending” means the publicly inspectable evidence is not enough to recommend as vetted teaching material.

## Unit decisions

### HTTP API Fundamentals

Keep one Vietnamese REST/API orientation as a **pending research lead**: [HiếuDz Studio, REST section at 21:40](https://www.youtube.com/watch?v=TQi7bAbjfQI&t=1300s). The creator’s chapter list shows API types, architecture styles, REST and RESTful topics. The clip is long (52:22 total), and the chapter map does not show reliable method, status, idempotency, or retry instruction. Do not promote it as the Unit’s complete learning resource until a curator checks the scoped segment.

Recommend [MDN’s HTTP overview](https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview) for an approachable protocol map and [RFC 9110 §9.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2) plus [§15](https://www.rfc-editor.org/rfc/rfc9110.html#section-15) for normative method and status semantics. The current `src.http` root points to the standard but does not direct learners to these exact sections.

### Software Security Fundamentals

The Vietnamese [OWASP Top 10:2025 explainer](https://www.youtube.com/watch?v=Ia6c-xXr0ec&t=85s) is a **pending** optional risk-taxonomy overview. Its watch-page description supplies chapter times for the 2025 list, broken access control, injection, and supply-chain failure. It is not a secure-coding course and does not cover the entire Unit. Confirm spoken content before publication.

Use [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) for resource checks/least privilege and [OWASP SQL Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html) for parameterized-query defenses. Keep the OWASP Top 10 taxonomy as optional context; replace the PostgreSQL tutorial as a general security reference. A focused XSS prevention guide is a useful future lookup, but remains pending direct inspection in this pass.

### Docker and Container Fundamentals

The Vietnamese [Docker beginner video](https://www.youtube.com/watch?v=tqpORyDA39k&t=311s) has an unusually useful creator-provided chapter map: container (05:11), container versus VM (09:27), image/registry (11:42), commands (21:46), first container (28:56), port mapping (42:29), and volumes (44:30). The description says it is Vietnamese narration of KodeKloud material. Keep it **pending** until a curator checks its narration, version claims, and reuse/attribution details; chapter metadata alone is not proof of teaching quality.

For direct practice, use Docker’s [Build and share a containerized application](https://docs.docker.com/get-started/introduction/) task flow. For image inputs and reproducibility, use [Building best practices](https://docs.docker.com/build/building/best-practices/). These pages were opened and their task/section navigation checked. Replace the broad `src.docker` Get Started landing page with these deeper destinations. Do not use the moving CNCF definition as a Docker learning reference.

### Kubernetes Fundamentals

Reject [“Kubernetes là gì”](https://www.youtube.com/watch?v=fbsBWQHxcpw) despite the engaging orchestra analogy. The creator description models “1 machine - 1 service”, says services are contained in containers, and uses master/slave node terminology; these statements oversimplify workload boundaries and conflict with current Kubernetes language/model. A second Vietnamese candidate, [Kubernetes cơ bản: Kiến trúc Kubernetes](https://www.youtube.com/watch?v=RmZgXjUEssk), is accurately scoped to etcd, API server, scheduler, controller manager, kubelet, and kube-proxy, but those internals are outside the Unit’s beginner operator outcomes; do not use it as the introductory path.

Recommend the official hands-on [Learn Kubernetes Basics](https://kubernetes.io/docs/tutorials/kubernetes-basics/) sequence for deploying, exposing, scaling, and updating an app; use the [Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) page for desired state, controllers, and rollout lookup. Both pages were opened and their relevant sequence/sections checked. Replace `src.k8s`’s Concepts landing page with these direct learning links. Add the exact [probe guide](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/) only after a direct link check; it is a pending lookup in this pass.

### Cloud Computing Fundamentals

Search found Vietnamese candidates [Mì AWS, Cloud and AWS basics](https://www.youtube.com/watch?v=ogkbs9OZL5o) (42:48) and [Cloud Computing là gì?](https://www.youtube.com/watch?v=fJcWwVP3vsI) (8:45). Their descriptions frame the lessons around AWS/AWS certification and do not expose chapter maps or transcripts. Keep both **pending**; available metadata does not establish provider-neutral coverage of shared responsibility, elasticity, failure domains, identity, and cost.

Use NIST [SP 800-145, The NIST Definition of Cloud Computing](https://csrc.nist.gov/pubs/sp/800/145/final) for provider-neutral service/deployment vocabulary and characteristics. It is the definitional baseline, not a current provider operations manual. Microsoft Learn’s [Describe Cloud Computing](https://learn.microsoft.com/en-us/training/modules/describe-cloud-compute/) is a structured candidate but remains pending until its full lesson breakdown is checked against the complete Unit scope. Retire the CNCF cloud-native definition as a default cloud-computing reference; keep AWS Well-Architected only as an optional, explicitly vendor-specific architecture example.

### CI/CD Fundamentals

Vietnamese candidates discovered: [DEVOPSEDU VN, CI/CD lesson 15](https://www.youtube.com/watch?v=olJZtO1jiuk) (8:29, part of a larger course) and [“Hiểu về CI/CD Trong 10 Phút”](https://www.youtube.com/watch?v=f9szfAZkVHY) (10:43). The first links a companion course/series, while the second has no chapter map or instructional outline. Both remain **pending** because the inspected public metadata cannot verify artifact promotion, pipeline permissions, safe recovery, or whether “delivery” and “deployment” are distinguished.

Recommend Atlassian’s [CI vs. delivery vs. deployment](https://www.atlassian.com/continuous-delivery/principles/continuous-integration-vs-delivery-vs-deployment) article for term separation, paired with GitHub’s concrete [Building and testing Node.js](https://docs.github.com/en/actions/use-cases-and-examples/building-and-testing/building-and-testing-nodejs) workflow. Both pages were opened. Label the latter as vendor-specific syntax and do not let it define NexEdu’s technology-neutral concepts. Current `src.git`, Docker, OWASP Top 10, and SRE monitoring references are each relevant to a slice but do not form an end-to-end CI/CD learning path. Add a CI/CD-specific security lookup only after verifying the direct OWASP destination.

### Observability and Performance Fundamentals

Two Vietnamese candidates have promising descriptions but remain **pending** until someone checks their actual narration/examples: [TechCraft, logs/metrics/traces](https://www.youtube.com/watch?v=QpIdcIxU55E) (5:51) describes telemetry signals, correlation IDs, p95, throughput, errors, and saturation; [Dev Bên Đường, Observability from A–Z](https://www.youtube.com/watch?v=e_2h2-5XAtM) (10:59) claims logs, metrics, traces, Golden Signals, SLI/SLO, incident response, and vendor tooling. The second is broader than the Unit and may over-index on Prometheus/Grafana/Loki.

Recommend OpenTelemetry’s [Signals](https://opentelemetry.io/docs/concepts/signals/) page for traces/metrics/logs vocabulary and Google SRE’s [Service Level Objectives](https://sre.google/sre-book/service-level-objectives/) chapter for objective setting and error-budget trade-offs. Both pages were opened and relevant sections checked. Keep the existing Google SRE monitoring chapter as supporting context, but use these direct links for signal taxonomy and objectives. A Prometheus histogram guide is a pending possible deep dive; it should not be required for the Unit’s vendor-neutral percentile outcomes.

## Candidate inventory and follow-up

The JSON records accepted, pending, and rejected items with exact URLs, resource type/language, duration/start point where verified, evidence inspected, cross-check, and link-only use basis. Pending video candidates should remain research-only until a curator watches the bounded segment or obtains a readable transcript. Content should continue to be authored independently inside the Unit; references provide optional explanation/practice and deeper lookup, never a dependency for access to canonical knowledge.
