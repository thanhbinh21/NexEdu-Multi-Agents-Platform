# Generated Artifacts (`data/generated/`)

Thư mục này lưu trữ các build outputs, compiled projections và verified dataset snapshots sinh ra từ source data (`data/canonical/`).

## Danh mục tệp
- `CANONICAL-CORPUS.json`: Corpus Roadmap đã biên dịch; số lượng và hash hiện tại được kiểm bằng `pnpm data:verify`.
- Báo cáo coverage lịch sử chỉ giữ tại [`docs/evidence/roadmap-centric/WAVE-A-COVERAGE.json`](../../docs/evidence/roadmap-centric/WAVE-A-COVERAGE.json); không tạo thêm bản sao ở đây. Hash của projection này khác freeze R1 cũ; xem [phân loại evidence](../../tasks/audits/README.md#data).

## Quy tắc
1. **Read-only / Generated**: Các tệp trong thư mục này được sinh tự động thông qua `pnpm data:export` hoặc `scripts/roadmap-centric/export-catalog.ts`.
2. **Không chỉnh sửa trực tiếp**: Mọi cập nhật nội dung phải thực hiện tại source data tương ứng trong `data/canonical/`.
3. **Không ghi đè evidence**: Cả `pnpm data:export` và chế độ `--content-only` chỉ sinh corpus dùng bởi importer. Evidence theo ngày ở `docs/evidence/` được giữ nguyên; không xuất thêm task snapshot.
