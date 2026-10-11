# Test Fixtures & Synthetic Datasets (`data/fixtures/`)

Thư mục này đại diện cho phân loại test fixtures, synthetic benchmark corpora và seed checkpoint state.

## Phân loại dữ liệu
- **AI Evaluation & Benchmarking Corpora**: Nằm tại `scripts/fixtures/m5-*.json` (M5 synthetic benchmarks, prompt-response evaluation pairs, observation logs).
- **Seeding Checkpoints & Manifests**: Nằm tại `scripts/fixtures/pre-m6-*.json` (Demo manifests, local hash state).
- **UI Test Captures**: Nằm tại `.playwright-mcp/` (Ephemeral browser UI test state).

## Phân biệt với Canonical Source Data
- **Canonical Data** (`data/canonical/`): Dữ liệu nghiệp vụ chuẩn xác, có tính thẩm quyền và provenance đầy đủ.
- **Fixtures** (`data/fixtures/` / `scripts/fixtures/`): Dữ liệu phục vụ kiểm thử, giả lập kịch bản hoặc đo lường kỹ thuật, không phải source of truth cho production catalog.
