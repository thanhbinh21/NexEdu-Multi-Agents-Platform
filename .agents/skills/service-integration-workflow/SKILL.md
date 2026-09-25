---
name: service-integration-workflow
description: Dùng khi đổi luồng qua Kong, service nội bộ, Kafka, outbox, retry, DLQ hoặc cache.
---

# Service Integration

Trace event/API từ producer đến consumer và xác định service owner. Theo boundary trong AGENTS.md. Dùng Kong, Kafka và Docker/Compose đang có; không dựng stack trùng. Kiểm tra behavior qua integration/API path liên quan.