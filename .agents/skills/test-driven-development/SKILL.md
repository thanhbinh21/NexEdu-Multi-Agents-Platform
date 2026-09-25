---
name: test-driven-development
description: Dùng khi đổi behavior hoặc sửa bug cần regression coverage.
---

# Test

Thêm regression test trước khi sửa bug nếu test đó bảo vệ failure hoặc contract thật. Ưu tiên normal service, database, API hoặc UI path khi sẵn có. Giữ test deterministic và chỉ bao phủ behavior quan trọng. Không thêm test để tăng coverage, kiểm tra câu chữ tĩnh hoặc cho config-only edit.