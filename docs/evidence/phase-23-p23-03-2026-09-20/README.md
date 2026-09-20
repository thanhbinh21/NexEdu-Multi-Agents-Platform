# Phase 23 P23-03 benchmark evidence

Protocol: p23-01-freeze-2026-09-20
Corpus: 24 cases, 16 development + 8 held-out; corpus hash is recorded in manifest.json.
Provider budget: 40 calls maximum, 4000 output tokens/request, 30000ms timeout, USD 2 cap.

Run `pnpm exec tsx scripts/phase23-benchmark.ts run` from the repository root after reviewing the frozen manifest.
If a run is interrupted by quota, use `pnpm exec tsx scripts/phase23-benchmark.ts resume`; it skips recorded run IDs.
The runner uses the real Course Service DraftAssistanceService boundary with a mocked Prisma persistence boundary. It never writes proposals to the database.
Human review is required for held-out AI rows and manual baseline rows in `review-template.csv`; blank scores are not treated as passing scores.
