# Test Fixtures & Synthetic Datasets (`data/fixtures/`)

## Creator learning path demo data

- `creator-learning-paths/manifest.json` contains three synthetic development paths that combine the existing JavaScript, TypeScript, React, Node.js, PostgreSQL and Web Security Courses.
- Run `pnpm seed:creator-paths` to validate the manifest and resolve Course references without changing data.
- Run `pnpm seed:creator-paths -- --apply` to create or update the paths through the local Kong API, submit them, record a development Admin review, and publish them for `/courses` discovery.
- The command requires the normal development runtime, reusable Creator/Admin accounts, and existing Courses from `pnpm dev:seed`. It accepts only a local HTTP Gateway and verifies the Auth/Course development database targets first.
- Re-running reuses paths by title, updates changed fixture content, and skips paths that already match. This is technical/development data; automated Admin review is not human validation.

Thư mục này đại diện cho phân loại test fixtures, synthetic benchmark corpora và seed checkpoint state.

## Phân loại dữ liệu
- **AI Evaluation & Benchmarking Corpora**: Nằm tại `scripts/fixtures/m5-*.json` (M5 synthetic benchmarks, prompt-response evaluation pairs, observation logs).
- **Seeding Checkpoints & Manifests**: Nằm tại `scripts/fixtures/pre-m6-*.json` (Demo manifests, local hash state).
- **UI Test Captures**: Nằm tại `.playwright-mcp/` (Ephemeral browser UI test state).

## Phân biệt với Canonical Source Data
- **Canonical Data** (`data/canonical/`): Dữ liệu nghiệp vụ chuẩn xác, có tính thẩm quyền và provenance đầy đủ.
- **Fixtures** (`data/fixtures/` / `scripts/fixtures/`): Dữ liệu phục vụ kiểm thử, giả lập kịch bản hoặc đo lường kỹ thuật, không phải source of truth cho production catalog.
