# API Agent Instructions

## Architecture

- The API is a TypeScript and Express service under `src/`.
- Keep routes, validation, services, middleware, and data-access code separated by responsibility.
- Use Zod for request and external-data validation and preserve existing error-response conventions.
- Do not introduce infrastructure or third-party integrations that the request does not require.
- Never commit credentials or secrets; load configuration through environment variables.
- Keep browser-demo behavior in the client unless API changes are explicitly requested.

## Implementation

- Use existing package scripts and TypeScript settings.
- Preserve security middleware and authorization checks on every protected route.
- Parameterize database operations and validate all user-controlled input.
- Add focused Vitest or integration tests for API behavior that changes.

## Code comments

- When creating or materially changing code, add concise comments where they
  clarify intent, non-obvious behavior, constraints, or important trade-offs.
- Keep comments accurate as behavior changes, and remove comments that are no
  longer relevant.
- Do not add comments that merely repeat what the code already says or explain
  obvious statements; prefer clear names and straightforward code.

## Verification

The API build script runs `tsc --project tsconfig.json`. Run `npm run build` from `api/`.

Before concluding API changes, run these commands from `api/`:

- `npm run typecheck`
- `npm run test`
- `npm run build`
- `npm run lint`
