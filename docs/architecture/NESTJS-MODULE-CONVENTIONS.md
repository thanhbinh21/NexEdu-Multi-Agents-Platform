# NestJS module conventions

**Current owner topology.** Platform hosts the Media and Notification modules. Use the [owner map](SERVICE-OWNERSHIP.md) and [Platform ADR](../decisions/ADR-019-platform-service-ownership.md) for release contracts. Historical deployment references identify the pre-cutover release.

These conventions support behavior-preserving backend refactors. Keep each service's established adapters and contracts while moving modules.

## Composition and ownership

- `src/app.module.ts` composes modules owned by that service. Keep feature behavior in its owner module.
- A feature exposes providers through Nest module `exports`; consumers import that module in one direction. Avoid circular imports and cross-service module imports. Services exchange data through their existing API or event contracts.
- Keep one-way flow from transport/API to application workflow, domain policy, then owner infrastructure. A module boundary does not change database ownership or authorize moving business decisions to another service.

## Request, validation, and response

- Validate untrusted request data at the service boundary and keep authentication, role, and resource-ownership checks in place. Kong supplies `x-user-id` and `x-user-role`; the owning service still authorizes access. Internal routes retain their current internal authentication.
- Preserve request actor and trace context already used by the service. Keep ordinary API responses in the existing `ApiResponse<T>` envelope (`success`, `code`, `message`, `data`, `trace_id`) and preserve each service's HTTP status, error mapping, retry metadata, and idempotency behavior.
- Keep existing DTO validation, guards, exception filters, and other service-specific adapters. Auth currently installs a global `ValidationPipe`; do not roll that configuration out across services as part of structural refactoring.
- Map known business failures to their established safe user-facing messages and use the approved fallback for unknown failures. Follow the root [user-facing error and information disclosure policy](../../AGENTS.md#global-user-facing-error--information-disclosure-policy); never expose raw exceptions or provider details.

## Transport exceptions

Keep raw-body handling where signature verification requires it, including Payment webhook verification and its existing minimal acknowledgement. Preserve streaming and download responses that use the raw response object. These endpoints keep their current status, body, and security behavior; do not force them through a generic response adapter.

## Architecture guard boundary

The architecture test enforces a zero-cycle budget for static value imports and re-exports between authored `*.module.ts` files under `services`, resolved with the repository TypeScript configuration. It excludes type-only edges and generated, `dist`, and `node_modules` directories. It does not inspect other source-file dependencies, computed/dynamic imports, or runtime Nest metadata.
