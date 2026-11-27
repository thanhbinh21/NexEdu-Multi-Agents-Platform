# Phase 3 final Development closure

User authorization: continue the 2026-11-28 00:30 ICT checkpoint through fixes, local verification, independent review and exact retirement after recovery/custody gates. No reset, billing, production deployment or unapproved provider LIVE calls. Work in the existing checkout; preserve pre-existing changes under `tasks/`.

## Implementation and verification

1. Reproduce remaining AI failures with `pnpm --dir services/ai-service test`; inspect URL normalization, validator and every caller before changing behavior. Use existing failing regressions first; add security cases where needed. Fix root causes and run the affected tests followed by the AI suite. Expected: zero failures, explicitly report integration skips.
2. Inspect root `package.json`, lockfile and `pnpm audit --json`; check official advisories, apply smallest compatible dependency updates and verify affected owners. Build and boot `web-client` from `Dockerfile.service` locally without production targets or provider dispatch. Expected: image boots, HTTP readback works, runtime dev dependencies/secrets absent.
3. Review Platform workload ownership, queues, process bounds and failure isolation with the independent reviewer. Repair confirmed Development findings with regression tests; retain owner ACLs and published contracts. Expected: relevant tests/build pass and independent review findings resolved.
4. Reconcile the retirement manifest against active configuration, provider inventory and recovery checksums. Copy recovery sets to the independently controlled backup destination, verify custody, retention and recovery before deleting exact originals. Never delete active resources, shared volumes or the last recovery set. Missing backup destination/custody is a cleanup gate, not permission to invent a vault. Expected: exact per-target receipts or explicit blockers.
5. Update the existing retirement manifest, architecture and Master Plan with actual results. Separate Development completion from the future production checklist (production targets, verified Resend domain, approved LIVE providers). Run `git diff --check`, schema release verification and relevant checks. Independent review of final diff; fix/retest confirmed findings.

## Review focus

Untrusted synthesis URLs must not acquire trusted evidence provenance; process cancellation must preserve accounting and stop children; image boot must survive dev dependency pruning; Media work must not starve Notification; retirements must retain recovery and exclude active targets.

## Execution ledger

- Baseline: checkpoint reused for previously passing owners and real Kong/browser flows. Full AI suite started to reproduce remaining failures. Read-only independent review dispatched as explicitly requested by PO.
- Cleanup: PO explicitly deferred external backup and dependent irreversible retirements; keep verified recovery artifacts in `secrets/phase3-recovery/`, do not request a vault again. Development work continues independently.
- AI RED→GREEN: reproduced original catalog spoof regression and added external URL mismatch regression; shared normalizer now preserves explicit URLs for deterministic validation. Both affected files pass (42 tests). Outside-sandbox baseline passed symlink/supervisor cases; no fixes needed there.
- Review fixes: corrected catalog fixture to match reader normalizedUrl/locator and reproduced RED before omitting either canonical representation. Media preflight and Mux shared admission gaps reproduced RED, fixed at shared entry points; controller/Mux/HTTP subset 75/75 PASS. Teardown uses afterEach and exact notification IDs in suite cleanup; guarded Neon probe 3/3 PASS.
- Dependencies: targeted updates and minimatch vendor advisory check; all-scope audit 0, frozen install exit 0. Earlier broad verification overlapped installation and heavy builds; discarded failures from transient resolution/timeout rather than weakening assertions. Final runs use stable dependencies and bounded concurrency.
- Architecture/tooling/seed 24 files / 208 tests PASS; schema release verification exit 0, manifest 57d7db5e unchanged. Docker reproduction found colocated tests importing intentionally excluded datasets; exclude test files from image context. Runtime now runs as node with owned app files.
- Final: `pnpm test:unit` native exit 0, 18/18 tasks; AI 1367 PASS/66 skipped, Learning 871 PASS/21 skipped; all six service builds exit 0. Seven obsolete pre-extraction Learning DB suites removed after independent coverage/ownership review; current owner fixtures retained, two type imports corrected. Guarded Platform probe native exit 0, 3/3; architecture/tooling/seed final 208/208.
- Final Docker image c7953c60 built/booted locally, UID1000, writable uploads, no source/secrets/TypeScript/Vitest, login HTTP200 and browser0errors. No production/provider acceptance claimed. Keep existing checkout and uncommitted diff; no commit/push/merge authorized.
