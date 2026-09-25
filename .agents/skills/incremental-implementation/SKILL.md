---
name: incremental-implementation
description: Dùng khi thay đổi trải qua nhiều file hoặc nhiều work slice độc lập.
---

# Implement

Bắt đầu bằng thay đổi nhỏ nhất nhưng hoàn chỉnh. Dùng lại service, database, script và package boundary hiện có. Chạy check tập trung cho đường đi vừa đổi. Tránh temporary infrastructure, phase-specific harness, feature flag cho phần dở dang và commit tự động.