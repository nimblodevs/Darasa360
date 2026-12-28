# Darasa360 API

The API is a TypeScript Express service. Start it with `npm run dev`, or build
and run it with `npm run build` and `npm start`.

See [DESIGN.md](./DESIGN.md) for backend layers, request flow, and conventions.

## Health and observability

- `GET /health`, `GET /health/live`, and `GET /health/ready` return
  `{"status":"ok"}` when the process is serving requests.
- Prometheus metrics are exposed at `http://localhost:9464/metrics` by
  default. Configure the listener with `METRICS_HOST` and `METRICS_PORT`.
- The root [`compose.yaml`](../compose.yaml) starts the local Prometheus and
  Grafana stack. Prometheus configuration is in [`../prometheus.yml`](../prometheus.yml),
  and Grafana dashboards and provisioning are in
  [`observability/grafana`](./observability/grafana). The stack scrapes completed
  request counts and durations, then provisions a dashboard for API availability,
  request rate, 5xx response ratio, and p95 request duration.
- For local monitoring with Docker Desktop, start the API with
  `METRICS_HOST=0.0.0.0` so Prometheus running in a container can reach its
  metrics endpoint through `host.docker.internal`. This endpoint has no
  authentication; use this setting only on a trusted development machine or
  monitoring network, and restrict access to port `9464`.
- HTTP request spans are exported over OTLP/HTTP. Set the standard
  `OTEL_EXPORTER_OTLP_ENDPOINT` or `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`
  environment variable to reach a collector. The default OTLP endpoint is
  `http://localhost:4318`.
- HTTP access logs are structured JSON and include generated request IDs.
  Active trace and span IDs are included for correlation and the trace ID is
  returned in the `x-trace-id` response header. Request logs omit URLs and
  headers to avoid recording sensitive query strings or credentials.
- Transaction handlers can use the operation context helper to generate an
  operation ID for logs and traces. This ID is for correlation, not
  idempotency. M-Pesa requests use persisted transaction IDs and
  idempotency fingerprints in Neon; the operation context ID remains separate.

The API also accepts `PORT` (default `3001`), `LOG_LEVEL` (default `info`), and
`SERVICE_NAME` (default `darasa360-api`). The metrics listener defaults to
loopback; only expose it to trusted monitoring networks.

### Run the local monitoring stack

In one PowerShell window, start the API from `api/`:

```powershell
$env:METRICS_HOST = "0.0.0.0"
npm run dev
```

In another PowerShell window, start Prometheus and Grafana from the project
root:

```powershell
docker compose up -d
```

Open [Grafana](http://localhost:3000) (`admin` / `admin` on first run; change
the password when prompted) and select the **Darasa360 API** dashboard in the
**Darasa360** folder. Prometheus is available at
[http://localhost:9090](http://localhost:9090). The dashboard fills in after
the API has received requests and Prometheus has scraped the metrics.

Prometheus keeps 15 days of metrics in a Docker volume. Stop the services with
`docker compose down`; this preserves the data.
Use `down -v` only when you intentionally want to delete the stored metrics
and Grafana data.

## M-Pesa Daraja gateway

The API uses Drizzle ORM with Neon's node-postgres driver. Set `DATABASE_URL`
to Neon's pooled connection string for app queries and
`DATABASE_URL_UNPOOLED` to the direct connection string for Drizzle Kit
migrations. Put local values in `.env.local`; it is ignored by git and loaded
before `.env`. Configure these values before running the connection check:

```powershell
npx.cmd tsx src/neon-version.ts
```

The script prints the connected Postgres version. Generate and apply schema
migrations with `npx.cmd drizzle-kit generate` and
`npx.cmd drizzle-kit migrate`. Choose the Neon branch before applying a
migration; Drizzle Kit uses `DATABASE_URL_UNPOOLED`.

The older [`migrations/0001_mpesa_transactions.sql`](./migrations/0001_mpesa_transactions.sql)
is retained for existing deployments. New Drizzle Kit migrations are written
under `drizzle/`; do not apply both migration paths to the same branch.

The gateway is server-side; Safaricom credentials belong only in the API
environment. Configure a random `MPESA_API_KEY` (at least 32 characters), the
Daraja sandbox credentials, and an independent `MPESA_CALLBACK_TOKEN` (at
least 32 characters). Set `MPESA_CALLBACK_BASE_URL` to a public HTTPS API URL;
Safaricom cannot reach `localhost`. Copy the variable names from
`.env.example`.

All routes are prefixed with `/api/v1/mpesa`; `/api/payments/mpesa` remains as
a compatibility mount. Payment and treasury operations require
`x-mpesa-api-key: <MPESA_API_KEY>` (Bearer authentication remains supported):

- `POST /stk-push` and `POST /stk-query`
- `POST /c2b/intents` and `POST /c2b/register-urls`
- `POST /b2c/payout`
- `POST /transaction-status`
- `POST /reversal`
- `POST /account-balance`
- `GET /transactions/:id`

Safaricom callback routes use the separate tokenized path
`/callbacks/:token/...`. STK results are verified through Daraja STK Query
before marking a payment successful. C2B validation accepts only a pending
intent with the matching reference and amount. Transactions and callback
outcomes are persisted in Neon; ledger posting still belongs to the domain
workflow.

For local safe smoke checks (no Neon or Safaricom credentials needed), run the
API with `MPESA_API_KEY` set to a random value of at least 32 characters and
use `postman/mpesa-local-smoke.postman_collection.json`. Set its `apiKey`
variable to the same value:

```powershell
postman.cmd collection run .\postman\mpesa-local-smoke.postman_collection.json `
  --env-var "apiKey=$env:MPESA_API_KEY" `
  --no-report-events
```

For sandbox tests, import `postman/mpesa-sandbox.postman_collection.json` and
`postman/mpesa-sandbox.postman_environment.json` into Postman, set the API key,
callback token, an authorized sandbox phone number, and the shortcode for
optional reversal tests in the local environment, then run:

```powershell
postman.cmd collection run .\postman\mpesa-sandbox.postman_collection.json `
  --environment .\postman\mpesa-sandbox.postman_environment.json `
  --no-report-events
```

The collection exercises health, STK, C2B, and callback handling. B2C payout,
transaction status, reversal, and account-balance requests are opt-in through
`runTreasuryOps=true`; provide valid sandbox transaction data first. The API
unit tests mock Safaricom and do not move funds. Postman CLI is a separate
installation from the Postman desktop app. On Windows, install it with
`npm.cmd install --global postman-cli`; use `postman.cmd` in PowerShell to
avoid the execution-policy-blocked `.ps1` shim.
