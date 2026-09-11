# Phase 16-A — Learner/Creator account boundary và Creator eligibility

## Problem

Mô hình cũ dùng một account Learner rồi chuyển role Instructor làm lẫn learning identity, content ownership và quyền publish. Admin approval trước đây còn đổi role user, trong khi product mới chỉ cần duyệt hồ sơ Creator lần đầu.

## Goal

Learner, Creator và Admin có boundary rõ ràng; Creator đăng ký account riêng, có thể chuẩn bị draft trước khi duyệt, và chỉ Creator đã được duyệt hồ sơ mới được publish nội dung của chính mình.

## Technical approach

- Reuse JWT, refresh session, Kong headers, AuthGuard/RoleGuard, Prisma và `InstructorRequest` physical table.
- Canonical domain role là `LEARNER | CREATOR | ADMIN`; migration map `STUDENT → LEARNER`, `INSTRUCTOR → CREATOR`. Legacy enum names/routes chỉ là compatibility adapter trong thời gian chuyển đổi.
- Registration dùng `accountType` server-validated; không có public ADMIN registration.
- `CreatorApplication` giữ physical `instructor_requests` để giảm migration risk, nhưng API canonical dùng `/creator/application`.
- Creator eligibility được Course Service hỏi qua Auth internal API với `x-internal-secret`; Course không truy cập Auth database.
- Publish validation tiếp tục deterministic (owner, published references, prerequisite/criterion checks). Không tạo content approval queue, AI review hoặc service mới.

## Ordered slices

1. Canonical role enum/migration và registration account intent.
2. Creator application aliases, approval chỉ cập nhật eligibility, không đổi role.
3. Auth internal eligibility endpoint và Course/Course-pack publish guard.
4. `/register/creator`, `/creator/apply`, `/studio` entry và bỏ link role-switch khỏi learner navigation.
5. Runtime verification qua Web → Kong → Auth/Course/Payment; migration chỉ chạy trên Neon development target đã xác nhận.

## Exit gate

- Learner và Creator signup/login/refresh tạo account type riêng.
- Learner không vào Creator APIs; Creator pending tạo draft nhưng publish bị từ chối.
- Admin approve Creator application mà không mutate account type.
- Creator approved tự publish resource của chính mình; resource owner khác bị từ chối.
- Không có public role switch hoặc per-course Admin approval.
- Runtime evidence ghi revision, Neon target, scenario và cleanup; chưa có production/shared data claim.

## Residual

Google OAuth creator intent, complete Studio route rename và full browser journey còn cần runtime verification/đợt UI acceptance tiếp theo. Physical `instructor_*` names được giữ có chủ đích cho compatibility.
