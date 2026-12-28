# Darasa360 Backend Design

## Architecture style

The backend is a **modular monolith**: one TypeScript/Express application and
deployment, organized into cohesive business modules. It is not a set of
microservices. Modules are grouped by business capability and own the routes,
validation, business rules, and persistence for that capability.

The API provides health endpoints, request logging, metrics, request tracing,
and an M-Pesa payment module backed by PostgreSQL.

## Directory structure

### Current platform foundation



### Modular business structure

Keep each business capability inside `src/modules/<name>/`. The M-Pesa module
is the first implemented example; its routes, provider integration, and
persistence stay together rather than being spread across global
`controllers/`, `services/`, or `repositories/` directories. Add finer-grained
files such as controllers, schemas, or services when the module's complexity
requires them; do not create empty layers preemptively.

The auth layout is a target structure for the authentication and authorization
module. It is not yet part of the current implementation.

```text
src/
  modules/                       # Feature-based domain modules
    auth/                        # Authentication and authorization module
      README.md                  # Token lifecycle, RBAC rules, and security caveats
      auth.routes.ts             # Authentication and authorization routes
      auth.controller.ts         # HTTP request handlers
      auth.schema.ts             # Zod request validation
      auth.service.ts            # Authentication and RBAC business rules
      auth.repository.ts         # Credential and identity persistence
    mpesa/                       # M-Pesa payment module
      README.md                  # Module structure and configuration
      mpesa.routes.ts            # Public router and error-handler exports; route registration
      mpesa.controller.ts        # Handler factory and HTTP callback processing
      mpesa.schema.ts            # Request and callback validation
      mpesa.service.ts           # M-Pesa operations and transaction persistence
      mpesa.daraja.ts            # Safaricom Daraja client and provider utilities
```

Keep cross-cutting platform concerns such as configuration, logging,
observability, and shared middleware outside business modules. The shared
logger belongs in `src/config/logger.ts`; keep operation-context helpers in
`src/utils/`.

## Module boundaries

- Each module owns its HTTP routes, validation, provider integrations,
  persistence interfaces/implementations, and module-specific types.
- `app.ts` composes modules by mounting their routers; it does not contain
  domain behavior.
- Use a module's `index.ts` as its public boundary when it provides one. The
  M-Pesa module currently exposes its router and error handler directly from
  `mpesa.routes.ts`; `app.ts` imports them from that file. The routes module
  imports `createMpesaController` and its option type from
  `mpesa.controller.ts`, registers the returned handlers, and re-exports
  `mpesaErrorHandler` and `MpesaRouterOptions`.
- Keep dependencies directed: routes register controller handlers,
  controllers coordinate request/response behavior and call module services,
  and services own provider or persistence operations. Modules with a
  separate repository layer should have services depend on repositories;
  M-Pesa currently keeps transaction persistence in `mpesa.service.ts`.
- Avoid circular module dependencies. If capabilities need coordination, put
  the orchestration in the owning application/service layer or extract a
  genuinely shared contract.
- Keep shared Drizzle schema and migration infrastructure under `src/db/`;
  feature-specific persistence mapping stays in its owning module.

## Transaction operation IDs

Generate one server-side UUID for each logical transaction operation with
`runWithOperationId`. The helper scopes the ID across asynchronous work,
returns it to the caller, adds it to Pino logs as `operation_id`, and annotates
the operation span. A transaction handler can return the ID in an
`x-operation-id` response header for support correlation.

An operation ID is distinct from a request ID and trace ID, and is not an
idempotency key. Retrying an operation creates a new ID unless a future
idempotency layer recognizes a caller-supplied key. The operation context
itself is in-memory and is not a persistence guarantee. M-Pesa transaction
deduplication is handled separately by persisted idempotency keys and request
fingerprints.

## Responsibilities and request flow

1. `index.ts` loads environment variables, starts telemetry, and only then
   imports and starts the HTTP server. This ordering ensures request
   instrumentation is registered before Express is loaded.
2. `server.ts` owns the HTTP listener and process signal handling. It closes
   the listener before flushing and shutting down telemetry.
3. `app.ts` composes middleware and mounts routes. It should not contain domain
   logic or database operations.
4. Request logging assigns a fresh request ID and returns it in the
   `x-request-id` response header. Once the HTTP span starts, its trace and span
   IDs are added to the completion log, and its trace ID is returned in the
   `x-trace-id` response header. Logs omit URLs and headers to avoid
   accidentally recording query-string data or credentials.
5. HTTP observability records a span and request metrics using bounded route
   names. Incoming trace context is used as the parent when provided.
6. Business module routes register controller handlers; controllers validate
   input with module schemas and call module-owned services. Keep database
   queries in the service or repository layer, as appropriate for the module.
   Transactional service operations should wrap the transaction in
   `runWithOperationId` so logs and traces share its ID.

## API conventions

- Mount business module routers under `/api/v1`, with each module owning its
  route paths beneath that prefix. Keep health endpoints and the Prometheus
  listener separate from versioned business routes.
- Define request and external-response schemas with Zod. Reject invalid input
  before calling domain services.
- Keep authorization checks alongside protected route registration. A route
  must not be considered protected merely because a controller checks it.
- Put business rules and transaction coordination in services. Repositories
  own parameterized database operations and persistence mapping.
- When business routes are added, use a consistent JSON error envelope with a
  stable error code and safe public message. Include the request ID for
  correlation, and never return stack traces or credentials.
- Keep the API independent from browser-demo behavior. The client remains the
  source of local demo records unless a backend feature is explicitly added.

## Code comments

When creating or materially changing API code, add concise comments to explain
intent, non-obvious behavior, constraints, or important trade-offs that are
not clear from the code itself. Keep comments accurate when behavior changes.
Do not comment every line or restate obvious operations; clear names and simple
code are preferable to redundant comments.

## Configuration and runtime

Validate environment configuration at startup; do not hardcode secrets.

| Variable                             | Default                        | Purpose                          |
| ------------------------------------ | ------------------------------ | -------------------------------- |
| `PORT`                               | `3001`                         | HTTP API listener                |
| `LOG_LEVEL`                          | `info`                         | Pino log threshold               |
| `SERVICE_NAME`                       | `darasa360-api`                | OpenTelemetry service name       |
| `METRICS_HOST`                       | `localhost`                    | Prometheus listener host         |
| `METRICS_PORT`                       | `9464`                         | Prometheus listener port         |
| `OTEL_EXPORTER_OTLP_ENDPOINT`        | `http://localhost:4318`        | Base OTLP/HTTP collector URL     |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | Derived from the base endpoint | Optional trace-specific OTLP URL |

The metrics listener defaults to loopback. Expose it only on a trusted
monitoring network. Do not log environment values or send credentials to
telemetry attributes.

## Health and observability

- `GET /health` is retained as the existing compatibility check.
- `GET /health/live` indicates that the process is responding.
- `GET /health/ready` indicates that the API listener is ready. It currently
  does not check database or payment-provider availability.
- Prometheus scrapes `/metrics` on the separate metrics listener. Metric
  dimensions must stay bounded; do not use request IDs, raw URLs, or user data
  as labels.
- Pino emits structured request logs with request, trace, and span IDs. Use
  these IDs to correlate a client report with server logs and distributed
  traces.
- OpenTelemetry exports HTTP request spans using OTLP/HTTP. Configure a
  collector with the standard `OTEL_EXPORTER_OTLP_*` environment variables.

Add a readiness dependency check only when the dependency is required to serve
the API. Keep liveness independent of downstream service availability.

## Verification

Run API checks from `api/`:

```powershell
npm run typecheck
npm test
npm run build
```
