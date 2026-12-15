# Đồng bộ sau khi NexEdu đổi lịch sử Git

Áp dụng cho các checkout có lịch sử cũ. Tạm ngừng push từ các máy và worktree cũ, kể cả tác vụ tự động.

1. Chạy `git status --short --branch` và `git worktree list`. Sao lưu riêng thay đổi chưa commit, tệp untracked và cấu hình bị ignore vào nơi hạn chế truy cập. Giữ nguyên nhánh cũ để đối chiếu. Nếu working tree còn thay đổi, chạy `git stash push -u -m "before NexEdu resync"` rồi kiểm tra stash và trạng thái sạch trước khi tiếp tục.
2. Xác nhận `origin` trỏ đúng NexEdu. Tạo nhánh làm việc mới từ lịch sử sạch trong checkout hiện có. Ví dụ với `main` và tên nhánh local chưa dùng.

```powershell
git fetch origin --prune
git switch --no-track -c resync/main origin/main
git rev-parse HEAD origin/main
```

3. Hai SHA phải trùng nhau. Nếu dùng nhánh khác, thay `main` ở cả ba vị trí bằng tên nhánh tương ứng. Nếu Git báo xung đột hoặc có nguy cơ ghi đè tệp, dừng và giữ bản sao lưu.
4. Đối chiếu công việc chưa push với mã mới. Chỉ chuyển các thay đổi cần thiết đã kiểm tra dữ liệu cá nhân và secret. Có thể dùng `git cherry-pick` cho từng commit riêng đã rà soát. Xem kỹ phần thay đổi trong stash trước khi khôi phục từng tệp. Chạy test liên quan và kiểm tra `git diff --check`.
5. Trước khi gửi PR, kiểm tra `git log --oneline origin/main..HEAD`. Chỉ push đích danh nhánh mới đã kiểm tra. Không merge, pull hay rebase cả lịch sử cũ, không push --all, --mirror, tag cũ hoặc force push. Không push vào `deploy` vì nhánh này kích hoạt build Production.

Giữ bản sao cũ riêng tư đến khi đối chiếu xong. Lịch sử cũ có tài liệu cá nhân. Không chia sẻ bundle hoặc tải bản sao lên GitHub.
