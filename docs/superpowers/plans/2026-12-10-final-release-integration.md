# NexEdu final release integration

Authority: PO release request in this session, including OAuth repair, Mux configuration, commit/push both branches, production migration/deployment and targeted smoke. Execute inline with independent Luna High reviews; current checkout only.

## Constraints

Preserve production data, owner DB isolation, deployment configuration, OAuth security, CPM/accounting and historical UNKNOWN/HOLD. No new provider LIVE campaign, Owner Apply, destructive seed, force push or new infrastructure. Secrets stay in ignored owner ENV files and encrypted transport. Keep all existing product features enabled.

## Task 1: Review and fix release blockers

- Audit working tree, remote refs, latest architecture/closure and owner migrations. Independent reviews cover AI and Knowledge changes.
- Reproduce production OAuth redirect and trace Web/BFF → Kong → Auth → Google → server handoff.
- Extend existing callback tests: configured APP_ORIGIN must win over internal bind URL and hostile forwarded headers for failure, login, link and reauthentication. Run RED, replace redirect bases with configured origin (local request fallback), run GREEN and existing auth regressions.
- Verify Mux names/format using native crypto; update ignored local and production Platform ENV only. No Mux API calls.
- Include child deadline migration in existing schema release allowlist; verify packaging, affected tests/typechecks/builds and lockfile audit.

## Task 2: Commit and integrate

- Inspect tracked/untracked changes and staged secret scan. Preserve unrelated report changes separately if outside release scope.
- Commit canonical Knowledge/Roadmap and AI changes in coherent groups, then OAuth/deployment fixes.
- Push binhdevk4; fast-forward deploy if possible, otherwise merge preserving deploy-only work. No force/reset.

## Task 3: Deploy and verify

- Await existing Actions schema/image and applicable CI results. Use immutable digests.
- Inspect production effective flags, workers, URLs and owner migration state privately. Back up current release configuration and verify migration target/recovery gates.
- Apply only pending owner migration using existing packaged release mechanism. Recreate affected services once using existing Compose deployment.
- Sync canonical dataset only through existing revision-guarded Admin draft → independent review → publish; preserve manual edits and stable IDs.
- Smoke production auth redirect, regular login when credentials available, Knowledge/Roadmap/detail, contextual AI/Workspace, Admin history/accounting, health/workers/migration status. Do not infer LIVE certification.

## Review focus

Internal bind URL leakage; unsafe redirect inputs; missing Mux or malformed keys; migration packaging omissions; stale catalog database despite fresh images; disabled production capabilities or missing workers. Test callback branches and configuration/startup, package migration and compare effective runtime/readback.

## Execution evidence

- Initial refs: binhdevk4 and deploy both 5890da74, equal origin after fetch; remote default main. Working tree includes legitimate Wave 1 and AI changes plus report edits.
- Production reproduction: Web callback without handoff returns https://0.0.0.0:3000/login; Auth authorization redirect uses correct public gateway callback with state/nonce/S256.
