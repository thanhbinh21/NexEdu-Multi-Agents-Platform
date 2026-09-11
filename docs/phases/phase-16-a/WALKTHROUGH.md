# Phase 16-A — Walkthrough

1. Mở `/register` và tạo account Learner. Account này đi vào learning surface và không có Studio action.
2. Mở `/register/creator` và tạo account Creator riêng. Creator có thể vào workspace và gửi hồ sơ tại `/creator/apply`.
3. Khi application còn pending, Creator được tạo/sửa draft nhưng Course Service từ chối publish vì Auth eligibility chưa `approved`.
4. Admin mở Creator applications và approve hồ sơ lần đầu. Approval chỉ ghi reviewer/status/audit; role account không bị chuyển từ Learner.
5. Creator đăng nhập lại hoặc refresh session, publish course/goal pack hợp lệ của chính mình. Validation nội dung vẫn deterministic; Admin không cần bấm duyệt từng content.
6. Creator khác, Learner hoặc account bị suspend không thể publish resource không thuộc quyền sở hữu.

Runtime walkthrough phải chạy qua Web → Kong → Auth/Course/Payment và ghi scenario evidence. Không sửa trực tiếp database, không dùng fixture để thay cho UI acceptance.
