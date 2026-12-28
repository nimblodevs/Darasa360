# Darasa360

Darasa360 is a school-management demo built with React, TypeScript, Vite, Tailwind CSS, TanStack Query, and Zustand. It runs entirely in the browser: seeded sample records and changes are stored in `localStorage`.

## Run locally

Requirements: Node.js 20+ and npm 10+.

```bash
cd client
npm install
npm run dev
```

To build the browser application:

```bash
cd client
npm run build
```

To build or check the API:

```bash
cd api
npm install
npm run typecheck
npm run test
npm run build
npm run lint
```

For browser tests, run them from `client/` and install Playwright's browser binaries once with `npx playwright install`.

No environment variables, hosted services, or database setup are required.

## Demo behavior and data

- The sign-in page's **Explore demo workspace** action opens the seeded admin workspace. Demo sign-in does not authenticate a real account.
- School, student, finance, guardian, timetable, library, boarding, and transport records are local sample data. Changes persist in this browser and origin across reloads.
- Payment, SMS, school onboarding, user management, and file-upload flows are simulated. They do not contact providers or send real payments or messages.
- Data is not shared across browsers or devices. Browser storage is not a secure or multi-user database and must not be used for real student records or production operations.
- To restore the original sample data, clear all local storage for this site and reload. Feature-specific settings and demo requests use additional keys.

The local data adapter and seeded dataset are in `src/lib/local-data-client.ts`; domain API helpers remain in `src/lib/api.ts`, `src/lib/libraryApi.ts`, `src/lib/timetableApi.ts`, and `src/lib/transportApi.ts`.
