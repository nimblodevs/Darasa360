# Workspace Agent Instructions

## TypeScript Requirements

- Always write application and tooling code in TypeScript.
- Use `.ts` for TypeScript modules and scripts, and `.tsx` for React components.
- Do not add or convert source files to JavaScript unless the user explicitly approves the exception.
- Prefer existing project TypeScript settings and strong types; avoid `any` unless an external API or third-party boundary requires an isolated cast.

## Local Data

- The application is a browser-only demo. Use `client/src/lib/local-data-client.ts` for seeded records, simulated actions, and `localStorage` persistence.
- Keep demo data, domain APIs, and shared types consistent when changing application data behavior.
- Do not add a remote database, authentication provider, file service, or payment/SMS integration unless the user explicitly requests one.
- Treat browser storage as non-secure demo storage; never use it for production credentials or real student information.

## Folder Instructions

- Follow [client/AGENTS.md](client/AGENTS.md) for browser application changes.
- Follow [api/AGENTS.md](api/AGENTS.md) for API changes.

## Builds

- Run `npm run build` from `client/` to build the browser application.
- Run `npm run build` from `api/` to build the API.
