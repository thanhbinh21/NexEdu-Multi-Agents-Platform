---
name: playwright-skill
description: Dùng MCP Playground / Playwright MCP để kiểm tra browser và runtime NexEdu thật.
---

# Browser Testing

Dùng Playwright MCP có sẵn trong phiên để mở app đang chạy, đọc accessibility snapshot, thao tác trang thật và kiểm tra console/network. Chỉ start service hiện có khi cần; dùng Neon development database theo normal path.

Dùng @playwright/test trong tests/e2e cho regression journey lâu dài. Không tạo browser runner, browser profile, server, package hoặc test stack riêng khi MCP và runtime hiện có đã đủ. Dọn test data và artifact do task tạo.