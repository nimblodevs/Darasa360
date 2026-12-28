# Client Agent Instructions

## Architecture

- This is a browser-only React and TypeScript demo.
- Use `src/lib/local-data-client.ts` for seeded records, simulated actions, and `localStorage` persistence.
- Keep local demo data, domain API helpers, and shared types consistent.
- Do not add remote authentication, database, file, payment, or SMS integrations unless explicitly requested.
- Treat browser storage as non-secure demo storage; never store real student or production credential data.

## Implementation

- Reuse existing components, hooks, stores, and domain helpers before adding new abstractions.
- Preserve the existing route, permissions, and workspace-context behavior.
- Use the existing React Query, Zustand, React Hook Form, Zod, Radix UI, and Tailwind patterns.
- Keep changes responsive and accessible; reuse UI components and status patterns.
- Add or update focused Vitest tests for behavior that changes.

## Verification

Before concluding client changes, run:

- `npm run typecheck`
- `npm run test`
- `npm run build`
- ESLint on every modified file
