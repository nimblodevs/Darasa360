# Darasa360° — School Management Platform

Multi-tenant school operations, academics, finance, prepaid family wallets, boarding, co-curricular, and guardian portal platform built with React, TypeScript, Vite, Tailwind CSS, TanStack Query, and Supabase.

## Project Directory

```text
darasa360/
├── package.json                  # Workspace scripts (dev, build, lint, preview)
├── AGENTS.md                     # Schema migration & verification rules
└── client/
    ├── README.md                 # Application & backend documentation
    ├── components.json           # shadcn/ui configuration
    ├── .env.example              # Frontend environment template
    ├── index.html                # HTML entry point
    ├── package.json              # Client scripts (dev, build, typecheck, test, lint, db:push, seed)
    ├── scripts/
    │   └── seed-auth-users.mjs   # Supabase Auth seeder for demo school admins & platform admin
    ├── supabase/
    │   ├── config.toml           # Local Supabase CLI config
    │   ├── seed.sql              # Idempotent demo data (10 schools, Cedar Grove Schools full fixtures)
    │   └── migrations/           # Ordered PostgreSQL schema, RLS & RPC migrations
    └── src/
        ├── App.tsx               # App shell, QueryClient & Router
        ├── routes.tsx            # Route registry
        ├── components/           # UI primitives & domain components (parents, wallets, dashboard, etc.)
        ├── contexts/             # AuthContext & WorkspaceContext (tenant/branch scoping & RBAC)
        ├── hooks/                # Reusable React hooks
        ├── layout/               # Sidebar & AppLayout
        ├── lib/                  # Supabase client, mock-supabase fallback, API wrappers, permissions & errors
        ├── pages/                # Feature & portal pages
        ├── stores/               # Zustand UI store
        └── types/                # Shared TypeScript definitions
```

## Tech Stack

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, shadcn/ui, TanStack Query v5, Recharts, Lucide Icons
- **Backend / Database**: Supabase (PostgreSQL, Row-Level Security, SECURITY DEFINER RPCs, Supabase Auth)
- **Local Fallback & Testing**: Local stateful `mock-supabase.ts` when Supabase env vars are omitted, Vitest + React Testing Library

## Local Development

### Prerequisites

- Node.js `>= 20`
- npm `>= 10`

### Run the App

From the repository root:

```bash
npm install
npm run dev
```

Or targeting the `client` workspace directly:

```bash
npm --workspace=client run dev
npm --workspace=client run typecheck
npm --workspace=client run lint
npm --workspace=client run test
npm --workspace=client run build
```

When `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are not configured, the client automatically runs against `src/lib/mock-supabase.ts` with pre-seeded demo tenants, roles, invoices, wallets, and guardian links.

### Environment Variables

For hosted Supabase, set frontend variables in `client/.env.local` (or root `.env`, never commit secrets):

- `VITE_SUPABASE_URL` — Supabase project URL (`https://<project-ref>.supabase.co`)
- `VITE_SUPABASE_ANON_KEY` — Supabase public anon key

For remote database migrations and auth seeding:

- `SUPABASE_ACCESS_TOKEN` — Supabase CLI access token (or `npx supabase login`)
- `SUPABASE_URL` — Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` — Service-role key used strictly by `scripts/seed-auth-users.mjs`
- Optional platform admin seeding: `PLATFORM_ADMIN_EMAIL`, `PLATFORM_ADMIN_FIRST_NAME`, `PLATFORM_ADMIN_LAST_NAME`

## Database Migrations & Seeding

Migrations live in `client/supabase/migrations/` and run in timestamp order:

1. `20261121170000_create_profiles.sql`
2. `20261121171000_create_school_schema.sql`
3. `20261129135416_create_cocurricular_module.sql`
4. `20261129135421_refresh_cocurricular_api_schema.sql`
5. `20261129182000_create_accounting_foundation.sql`
6. `20261129193000_create_boarding_foundation.sql`
7. `20261129193005_refresh_boarding_api_schema.sql`
8. `20261201032500_grant_school_admin_all_modules.sql`
9. `20261202031500_create_wallets_module.sql`
10. `20261202060000_allow_preledger_invoice_payments.sql`
11. `20261202090000_create_parents_guardians_module.sql`

Apply migrations and sync seed data to the linked hosted project from `client/` (or via `--workspace=client`):

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npm --workspace=client run db:push   # Apply pending migrations only
npm --workspace=client run seed      # Apply migrations + seed auth accounts + push supabase/seed.sql
```

### Seed Data Overview

`client/supabase/seed.sql` is idempotent and seeds ten demo schools (including **Cedar Grove Schools** with complete data across organization, branches, role templates, users, curricula, grade levels, academic calendar, classrooms, students, enrollments, co-curricular activities, boarding hostels/beds, fee structures/invoices/payments, accounting journals, prepaid guardian wallets, and parent-guardian links). Demo students use synthetic `DEMO-` admission numbers.

The Auth seeder (`scripts/seed-auth-users.mjs`) skips existing users, creates missing accounts with confirmed email, and stores generated demo passwords locally in git-ignored `client/seed-auth-credentials.local.json`.

If PostgREST reports a missing table or column in the schema cache after manual SQL changes, refresh the schema cache:

```sql
notify pgrst, 'reload schema';
```

## Roles & Access Scopes

- **Platform Admin (`is_platform_admin`)**: Creates/suspends schools, switches tenant context, views cross-school directories, and accesses reconciliation & hard-unlink tools.
- **School Admin / Principal (`ADMIN`)**: Full tenant-wide administration across staff, roles, academics, students, guardians, finance, boarding, and reports.
- **Class Teacher (`CLASS_TEACHER`)**: Stream-level student attendance, behaviour, and report card approvals.
- **Subject Teacher (`SUBJECT_TEACHER`)**: Exam marks and SBA outcomes for assigned subjects and streams.
- **Bursar (`BURSAR`)**: Fee structures, invoices, ledger adjustments, M-Pesa/fee payments, guardian wallets (`WALLET_READ_ALL`, `WALLET_CREDIT`, `WALLET_DEBIT`), and guardian linking/transfers.
- **Parent / Guardian (`PARENT`)**: Guardian portal (`/profile`, `/profile/children`, `/wallet`) scoped strictly to active non-revoked linked children and visibility flags.
- **Student (`SELF`)**: Self-scoped timetable, results, and attendance.

## Core Feature Modules

### Dashboard & Fee Analytics

- Live KPI cards (**Students on roll**, **Classrooms**, **Fees billed**, **Outstanding**) compute insights directly from database enrollments, fee payments, due dates, and branch currency settings with semantic status icons.
- **Fee collection** summary aligns Collected, Outstanding, and Total billed figures dynamically.

### Finance Foundation

Managed by `20261129182000_create_accounting_foundation.sql` and `20261202060000_allow_preledger_invoice_payments.sql`:

- School-scoped fiscal years/periods, chart of accounts, cost centres, immutable double-entry journals, and fee payment records.
- Issuing an invoice posts receivable and fee income journals; recording cash, bank, or M-Pesa payments posts settlements atomically (with support for pre-ledger invoices).
- Branch currency (default `KES`) is used consistently across ledgers and wallets.

### Student & Guardian Wallets (`WAL`)

Managed by `20261202031500_create_wallets_module.sql`:

- Prepaid family wallets with integer minor-unit (`cents`) arithmetic, append-only `wallet_transactions` ledger, idempotent `settle_invoices_from_wallet` and `admin_adjust_wallet` RPCs, and active + `is_financial_guardian` enforcement.
- **Routes**:
  - `/wallet` — Guardian wallet overview (`WALLET_READ_OWN`)
  - `/wallet/transactions` — Cursor-paginated ledger with CSV export (`WALLET_READ_OWN`)
  - `/wallet/settle` — Multi-invoice wallet settlement flow (`WALLET_SETTLE_OWN`)
  - `/admin/wallets` — School guardian wallet directory (`WALLET_READ_ALL`)
  - `/admin/wallets/:parentId` — Guardian wallet detail & transaction ledger (`WALLET_READ_ALL`)
  - `/admin/wallets/:parentId/credit` & `/debit` — Audited manual wallet adjustments (`WALLET_CREDIT`, `WALLET_DEBIT`)
  - `/admin/wallets/reconcile` — Platform Admin read-only ledger vs cache drift diagnostics (`WALLET_RECONCILE`)

### Parents & Guardians (`PAR`)

Managed by `20261202090000_create_parents_guardians_module.sql`:

- Extends `guardians` (`occupation`, `employer`, `address`) and `guardian_students` (`relationship_type` enum, `is_primary_communication`, `is_primary_fee_payer`, `can_view_grades`, `can_view_attendance`, `can_view_finance`, `can_view_behavior`, `is_financial_guardian`, `access_revoked_at`, `revoked_reason`).
- **Domain Invariants**:
  - Partial unique indexes enforce at most one active `is_primary_fee_payer` and one active `is_primary_communication` per student.
  - Primary roles cannot be revoked directly—they must be transferred to another guardian first (`transfer_primary_role`).
  - Revocation is terminal and immutable (`student_parents_no_unrevoke` trigger clears all flags and sets `access_revoked_at`).
  - Clear separation between `can_view_finance` (read-only statements) and `is_financial_guardian` (payment/wallet agency).
- **Routes**:
  - `/profile` — Guardian contact & metadata self-service (`PAR_READ_OWN`)
  - `/profile/children` — Active linked children with strict visibility-flag tile omission (`PAR_READ_OWN`)
  - `/profile/children/:studentId` — Child detail & conditional finance settlement (`PAR_READ_OWN`)
  - `/admin/students/:studentId/guardians` — Student guardians management, primary transfer & revocation modal (`PAR_READ_ALL`)
  - `/admin/students/:studentId/guardians/link` — Search/create parent + link with student-name confirmation guardrail (`PAR_LINK`)
  - `/admin/parents` — Searchable parent directory & creation (`PAR_READ_ALL`)
  - `/admin/parents/:parentId` — Parent detail, wallet summary & linked students (`PAR_READ_ALL`)

### Co-curricular & Boarding

- **Co-curricular** (`20261129135416_create_cocurricular_module.sql`): School/branch activities, term memberships, staff assignments, attendance sessions, events, and achievements under **Student life → Activities**.
- **Boarding** (`20261129193000_create_boarding_foundation.sql`): Optional school-level enablement, single-gender hostels, rooms/beds, day/boarder profiles, allocations, transfers, bed swaps, and hostel staff assignments under **Boarding**.
