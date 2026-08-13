# Contract matrix — Initial static map

> Trạng thái: bản đầu sau Phase 1 inventory. Chưa phải sign-off contract cuối.
>
> Source code và runtime config là nguồn sự thật. Mismatch được ghi lại, không tự động sửa trong bước này.

## 1. Canonical response shape hiện hữu

`packages/types/src/index.ts` hiện định nghĩa:

```ts
interface ApiResponse<T = unknown> {
  success: boolean;
  code: number;
  message: string;
  data: T | null;
  trace_id: string;
}
```

Master implementation plan minh họa `code: string`, nhưng source, guards, filters, controllers và tests đang dùng HTTP status dạng `number`. Theo repository instructions, matrix này ghi nhận `number` là contract hiện hữu cho đến khi có quyết định thay đổi API riêng.

## 2. Client → Kong → service

Frontend server actions và API client dùng `GATEWAY_URL` mặc định `http://localhost:8000`. Không tìm thấy frontend gọi trực tiếp backend service port.

| Gateway path | Upstream | Protected route | Public route | Header behavior |
|---|---|---|---|---|
| `/auth`, `/instructor` | auth `:3101` | JWT trên auth/instructor protected routes | allowlist auth/instructor public paths | Xóa header user từ client; protected route inject user ID/role từ JWT |
| `/course` | course `:3002` | JWT | public allowlist | Như trên |
| `/learning` | learning `:3006` | JWT | public allowlist | Như trên |
| `/community`, `/qa` | community `:3007` | JWT | public allowlist | Như trên |
| `/payment` | payment `:3003` | JWT | VNPay/public allowlist | Như trên |
| `/media` | media `:3004` | JWT | health/public media allowlist | Như trên |
| `/notification` | notification `:3005` | JWT | health/public allowlist | Như trên |
| `/ai` | AI `:3008` | JWT bearer/cookie routes | health/public allowlist | Như trên |

Global plugins: `cors`, `correlation-id`. Protected routes dùng `jwt`, `request-transformer` và `post-function`; public routes dùng request transformation và pre-function allowlist/termination.

## 3. Service route families

| Service | Main public/protected controller families | Internal families |
|---|---|---|
| Auth | auth, admin users/config/audit, instructor requests, support | `/internal/users/:id`, user batch, instructors, admins, audit logs |
| Course | courses, categories, chapters, lessons, instructor, admin/reviews/DLQ | course, curriculum, lesson, transcript/AI context, instructor course IDs |
| Learning | enrollment, progress, certificates, admin DLQ | enrollment check, course completion, lesson completion |
| Payment | orders, VNPay return/IPN, earnings, payouts, order history | Không expose `/internal/*` |
| Media | health, local/external/presigned upload, media lifecycle | Không expose `/internal/*` |
| Notification | user notifications, admin history | create notification |
| Community | posts/comments/reactions, questions/answers/upvotes | Không expose `/internal/*` |
| AI | existing quiz-session submit/history/status | quiz pass check |

## 4. Internal API matrix

| Owner | Method/path | Guard | Known callers |
|---|---|---|---|
| Auth | `GET /internal/users/:id` | `InternalGuard` class-level | Notification |
| Auth | `POST /internal/users/batch` | `InternalGuard` class-level | Course, community, payment |
| Auth | `GET /internal/instructors` | `InternalGuard` class-level | Course |
| Auth | `GET /internal/admins` | `InternalGuard` class-level | Payment |
| Auth | `POST /internal/audit-logs` | `InternalGuard` class-level | Course, payment |
| Course | `GET /internal/courses/:id` | `InternalGuard` method-level | Payment, learning, community |
| Course | `GET /internal/courses/:id/curriculum` | `InternalGuard` | Learning |
| Course | `GET /internal/lessons/:id` | `InternalGuard` | Learning, community |
| Course | `GET /internal/instructors/:id/courses` | `InternalGuard` | Community |
| Course | internal lesson AI-context/transcript get/mutate/retry | `InternalGuard` | Chưa thấy tracked source caller |
| Learning | `GET /internal/enrollment/check` | `InternalGuard` | Course, community |
| Learning | `GET /internal/courses/:courseId/completion` | `InternalGuard` | Course |
| Learning | `GET /internal/lessons/:lessonId/completion` | `InternalGuard` | Chưa thấy tracked source caller |
| Notification | `POST /internal/notifications` | `InternalGuard` | Auth, payment |
| AI | `GET /internal/quiz/check` | `InternalGuard` class-level | Learning |

`InternalGuard` fail-closed nếu expected secret hoặc provided secret rỗng/sai, trả HTTP 403 với `ApiResponse<null>`. `x-internal-call` chỉ ghi nguồn gọi; không thay thế authentication.

## 5. Service-to-service dependency graph

```text
auth ────────────────> notification
course ──────────────> auth, learning
community ───────────> auth, course, learning
learning ────────────> course, ai
notification ────────> auth
payment ─────────────> auth, course, notification
ai ──────────────────> no tracked HTTP caller
media ───────────────> no tracked HTTP caller
```

Không tìm thấy service import database/source path của service khác.

## 6. Event contract matrix

| Topic | Payload owner | Producer | Consumer groups/owners | Retry/DLQ |
|---|---|---|---|---|
| `payment.order.completed` | Shared Zod/type contract | Payment outbox | Learning enrollment creator, payment earnings handler, notification payment handler | 5s → 30s → 1m → `system.dead-letter` |
| `learning.enrollment.created` | Shared Zod/type contract | Learning outbox | Course enrollment counter, notification enrollment handler | 5s → 1m → `system.dead-letter` |
| `course.catalog.published` | Shared course snapshot contract | Course | Course read model | 5s → 1m → DLQ |
| `course.catalog.updated` | Shared course snapshot contract | Course | Course read model | 5s → 1m → DLQ |
| `course.catalog.archived` | Shared course snapshot contract | Course | Course read model | 5s → 1m → DLQ |
| `course.catalog.deleted` | Shared course snapshot contract | Course | Course read model | 5s → 1m → DLQ |
| `course.catalog.review-changed` | Shared course snapshot contract | Course | Course read model | 5s → 1m → DLQ |
| `system.dead-letter` | Shared retry envelope/header | Shared retry wrapper | Learning DLQ processor | Persist `FailedEvent`; admin retry/resolve flow |

Shared envelope fields: `event_id`, `event_type`, `timestamp`, `trace_id`, `data`. Kafka partition key được caller truyền theo entity; retry wrapper manual-commit sau success hoặc sau khi bàn giao sang retry/DLQ.

## 7. Payment-critical contract

| Boundary | Static result |
|---|---|
| Order amount/input | Client không gửi amount; payment lấy course price/instructor/status qua course internal API |
| Gateway auth | Create/continue/list order routes dùng protected Kong route và `AuthGuard` |
| VNPay verification | Verify checksum, success status và amount so với stored Order |
| Order completion | Order update, aggregate events và outbox enqueue trong một Prisma transaction |
| Enrollment creation | Learning kiểm existing enrollment, unique keys và xử lý race `P2002` |
| Downstream event | Enrollment và enrollment outbox được tạo trong cùng transaction |
| Retry/failure | Shared retry chain và DLQ; payment/learning outbox có retry count/status |

## 8. Database ownership matrix

| Database owner | External access mechanism |
|---|---|
| Auth | Internal user/admin/audit HTTP APIs |
| Course | Public/protected catalog APIs, internal course/lesson APIs, Kafka catalog snapshot |
| Learning | Protected learning APIs, internal enrollment/completion APIs, enrollment events |
| Payment | Protected order/earnings/payout APIs và VNPay callbacks |
| Media | Media/upload APIs |
| Notification | Notification APIs và event consumers |
| Community | Community/Q&A APIs |
| AI | Quiz APIs/internal quiz check |

Mỗi owner có schema/migration riêng; chưa thấy direct cross-database client access.

## 9. Health and response-shape matrix

| Runtime | Health route | Full `ApiResponse` shape | Static status |
|---|---|---|---|
| Kong | `/health` request-termination | Có | Fixed; declarative response includes `data` and `trace_id` |
| Auth | `/health`, `/livez`, `/readyz` | Có | Verified |
| Course | same | Có | Verified |
| Media | same trong `MediaController` | Có | Verified |
| Payment | same | Có | Verified |
| Notification | same | Có | Verified |
| AI | same | Có | Verified |
| Community | same | Có | Fixed; controller regression test passes |
| Learning | same | Có | Fixed; controller regression test passes |

Exception/response handling hiện không hoàn toàn đồng nhất:

- Auth và AI dùng shared `HttpExceptionFilter`.
- Course và learning dùng service-specific filter + response status interceptor.
- Community, media, notification và payment dùng service-specific filters.
- Controller implementation kết hợp return object và Express `@Res()`.

Phase 2 phải kiểm tra endpoint-level shape trước khi quyết định chuẩn hóa; không được bulk-refactor chỉ dựa trên pattern khác nhau.

## 10. Contract mismatches/candidates cần review

| Candidate | Evidence | Chưa thực hiện vì |
|---|---|---|
| `ApiResponse.code` plan/source mismatch | Plan ghi `string`; shared source ghi `number` | Đổi type sẽ phá contract rộng |
| Health response không đồng nhất | Kong, community, learning thiếu field chuẩn | Cần xác định health consumer và regression test |
| Smoke route coverage thiếu | Không test community, notification, AI; config file bị thiếu | Thuộc testing audit/fix batch |
| Internal routes chưa thấy caller | Course AI-context/transcript internal variants, learning lesson completion | Cần kiểm tra scripts/docs/runtime lookup trước khi xóa |
| Course `FailedEvent` writer chưa thấy | Schema/admin controller có, source search chưa có create/upsert writer | Có thể là migration residue hoặc missing runtime; cần audit Kafka/DLQ sâu |

Không có public/internal API path, event schema hoặc database ownership nào bị thay đổi khi tạo matrix này.

## 11. Phase 5 final verification

Ngày xác minh: 2026-08-13.

| Contract rule | Result | Evidence |
|---|---|---|
| Client traffic goes through Kong | `PASS` (static) | Frontend API base/action calls target Gateway prefixes; Kong maps all eight service route families. |
| Protected identity comes from Kong | `PASS` (static) | Protected routes remove client identity headers and inject JWT-derived user headers. |
| `/internal/*` requires shared secret | `PASS` (static) | Tracked internal controllers apply `InternalGuard`; tracked HTTP callers send `x-internal-secret`. |
| Database ownership | `PASS` (static) | No service source imports another service's Prisma client/schema/source. |
| Kafka idempotency/reliability | `PASS` (static + unit) | Payment/enrollment use transactional outbox and idempotency; retry topics and `system.dead-letter` remain wired; payment has 20 regression tests. |
| Public response shape | `PASS` for audited health/payment/media paths | Health mismatch fixed. Existing service-specific filters/interceptors remain compatibility implementations; no unsafe bulk refactor was made. |
| Runtime Gateway smoke | `NOT RUN` | Docker daemon and Kong CLI are unavailable in this environment; see `06-validation-report.md`. |

Intentional compatibility exceptions are implementation-level (different filters, interceptors and selected direct `@Res()` usage), not a license to change the documented response envelope. Any future endpoint normalization must be covered endpoint-by-endpoint.
