# Phase 16-G — Creator/Admin operations

## Problem
Operational surfaces dễ biến Admin thành người duyệt từng course và thiếu boundary giữa application approval với content validation.

## Goal và technical approach
Dùng lại Admin moderation route, Creator layout, audit hooks và Course deterministic validation. Admin approve/request changes Creator application, archive/hide content khi policy yêu cầu và quản lý operational evidence. Creator approved tự publish; không có content approval queue.

## Exit gate
- Admin không có publish/reopen course action.
- Creator pending không publish được; Creator approved publish được resource hợp lệ.
- Ownership, access và application status được kiểm tra server-side.
- Discovery editing tách khỏi Creator application approval.

## Residual
Full payment/earnings, suspension/report flow, ownership isolation và accessibility runtime còn thuộc final Phase 16.