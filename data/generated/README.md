# Generated Artifacts (`data/generated/`)

Thư mục này lưu trữ các build outputs, compiled projections và verified dataset snapshots sinh ra từ source data (`data/canonical/`).

## Danh mục tệp
- `CANONICAL-CORPUS.json`: Toàn bộ bộ dữ liệu Roadmap đã biên dịch (139 items, 70 roadmaps, 284 sources, 213 resources, 287 mappings).
- `WAVE-A-COVERAGE.json`: Báo cáo coverage của các roadmap thuộc Wave A và mapping kiểm chứng.

## Quy tắc
1. **Read-only / Generated**: Các tệp trong thư mục này được sinh tự động thông qua `pnpm data:export` hoặc `scripts/roadmap-centric/export-catalog.ts`.
2. **Không chỉnh sửa trực tiếp**: Mọi cập nhật nội dung phải thực hiện tại source data tương ứng trong `data/canonical/`.
3. **Đồng bộ hóa với historical evidence**: Output khi build được đồng bộ song song với `tasks/audits/roadmap-centric/` để bảo toàn bằng chứng kiểm toán lịch sử.
