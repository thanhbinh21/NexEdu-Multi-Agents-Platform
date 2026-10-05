# M5 tooling history

After §20, [`m5-final-verification.mjs`](./m5-final-verification.mjs) is the only current M5 command entry point, restricted to inspection. The file itself is hash-pinned by the v6 protocol and cannot be simplified or replaced in place. Current disposition remains in the [M5 register §20](../tasks/audits/next-stage/M5-ai-capability-platform.md#20-final-bounded-completion-pass-and-source-support-rejection--2026-10-06).

Current local inspection commands:

```powershell
node scripts/m5-final-verification.mjs history
node scripts/m5-final-verification.mjs config
```

`history` verifies the 76-file historical manifest and the register prefix through §19; it does not cover every v6 artifact. `config` reports credential presence and non-secret provider flags, without calling providers. Both require the existing root development ENV. `live-config` is optional normal Kong inspection requiring running Auth/Course services; it authenticates but does not generate. Normal capability regression belongs to the Course owner tests under `services/course-service/test/draft-assistance/`, not these experiment runners.

All generation/preparation/diagnosis/freeze/review/cleanup/ENV mutation modes are completed historical workflow, not current executable paths. Do not use `scan` to perform a fresh check: it overwrites the §20 secret-scan evidence. The original generation guards and deleted fixture do not authorize a replay. No M5 runner is a normal application startup or package-script dependency.

`m5-current-verification.mjs` is historical v5 provenance, pinned by the v5 protocol and v6 history manifest. `fixtures/m5-v6-s5-contract-correction.mjs` is a frozen one-time schema-correction artifact; both API slots are consumed. Neither is an active executable verification path. Keep their paths and bytes for hash lineage. v6 protocol/ledgers preserve unsuccessful calls as well as accepted rewrite evidence; later fixes do not retroactively qualify earlier calls.

The original freezes and history manifests pin specific path sets; they do not hash every later byproduct. Consult each protocol for its exact `frozenFiles` and run gate. Do not rerun a historical command to recreate evidence: some runners call providers or the development API/database, and others can append to one-time ledgers.

| Register scope | Historical tooling | Evidence and status |
| --- | --- | --- |
| §§12–14, Phase A and benchmark v1 | `m5-preflight.mjs`, `m5-provider-probe.mjs`, `m5-benchmark.mjs`; `tests/tooling/m5-benchmark.test.ts` | `fixtures/m5-freeze.json`, `m5-phase-b-*`, `m5-provider-*`, `m5-corpus.json`, and `m5-benchmark-runs.jsonl`. Benchmark stopped after failures; no candidate qualified. |
| §15, Recovery v2 | `m5-recovery.mjs`; `tests/tooling/m5-recovery.test.ts` | `fixtures/m5-recovery-*-v2.*` plus the v1 history manifest. Candidates stopped; no model qualified. |
| §§16–17, development readiness and v3 experiment | `m5-dev-preflight.mjs`, `m5-dev-qualification.ts`, `m5-dev-acceptance.mjs` | `fixtures/m5-dev-*`. These record bounded development checks; the v3 comparison failed its qualification gates. |
| §18, original v4 runtime and supplemental S2 run | `m5-v4-provider-smoke.mjs`, `m5-v4-runtime-acceptance.mjs`, `m5-v4-s2-contract-correction.mjs`; `tests/e2e/m5-ai-development.spec.ts` | `fixtures/m5-v4-*`, including the UI ledgers, safe-off attempt journal, and one-time claim files. Preserve both failed and successful attempts as recorded. The claim files are not in the original history manifest, but the E2E runner creates them exclusively and the protocols require an atomic run claim plus append-only evidence; they prevent replay and record transaction state. Keep them with their ledger rows. |
| §19, integrated v5 | `m5-current-verification.mjs` | `fixtures/m5-v5-*`; runner and artifacts are pinned by the v6 history manifest. The word “current” in this historical filename does not make it an active path. |
| §20, final bounded v6 | Historical mutation modes in `m5-final-verification.mjs`; `fixtures/m5-v6-s5-contract-correction.mjs` | `fixtures/m5-v6-*` protocols, runtime ledgers, UI/persistence/review/qualification/cleanup/config/scan evidence. The correction runner has consumed both API slots. v6 protocol hashes are also recorded in ledgers, and final review pins eight artifacts. Keep failed calls and the rejected UI false PASS as recorded. |

The post-§20 reference audit retained every hash-pinned runner and artifact at its original path. The unreferenced, unpinned `m5-v6-qa-local-diagnosis.json` temporary local reproduction was removed; the observed rejected claims, old build hashes, current regression tests and §20 diagnosis remain. No new runner or evidence manifest was added for cleanup. Historical tooling tests remain because they are referenced by the frozen experiment records and verify replay/measurement gates; they do not qualify the current product.

The v4 Playwright spec is a completed one-time evidence run. `tests/e2e/playwright.config.ts` excludes it from normal discovery because replay would reuse a deleted fixture and historical ledger. Its four tests remain in the frozen spec; do not rerun them.

Historical evidence is technical/development provenance. It does not establish production qualification, human validation, or authorization for another run. Use the current register and its explicitly authorized verification path for new work.
