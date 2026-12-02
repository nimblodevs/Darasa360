# Welcome to Your Miaoda Project

## Project Info

## Project Directory

```
├── README.md # Documentation
├── components.json # Component library configuration
├── .env.example # Environment variable template
├── index.html # Entry file
├── package.json # Package management
├── public # Static resources directory
│   ├── favicon.png # Icon
│   └── images # Image resources
├── src # Source code directory
│   ├── App.tsx # Entry file
│   ├── components # Components directory
│   ├── context # Context directory
│   ├── db # Database configuration directory
│   ├── hooks # Common hooks directory
│   ├── index.css # Global styles
│   ├── layout # Layout directory
│   ├── lib # Utility library directory
│   ├── main.tsx # Entry file
│   ├── routes.tsx # Routing configuration
│   ├── pages # Pages directory
│   ├── services # Database interaction directory
│   ├── types # Type definitions directory
├── tsconfig.app.json # TypeScript frontend configuration file
├── tsconfig.json # TypeScript configuration file
├── tsconfig.node.json # TypeScript Node.js configuration file
└── vite.config.ts # Vite configuration file
```

## Tech Stack

Vite, TypeScript, React, Supabase

## Development Guidelines

### How to edit code locally?

You can choose [VSCode](https://code.visualstudio.com/Download) or any IDE you prefer. The only requirement is to have Node.js and npm installed.

### Environment Requirements

```
# Node.js ≥ 20
# npm ≥ 10
Example:
# node -v   # v20.18.3
# npm -v    # 10.8.2
```

### Installing Node.js on Windows

```
# Step 1: Visit the Node.js official website: https://nodejs.org/, click download. The website will automatically suggest a suitable version (32-bit or 64-bit) for your system.
# Step 2: Run the installer: Double-click the downloaded installer to run it.
# Step 3: Complete the installation: Follow the installation wizard to complete the process.
# Step 4: Verify installation: Open Command Prompt (cmd) or your IDE terminal, and type `node -v` and `npm -v` to check if Node.js and npm are installed correctly.
```

### Installing Node.js on macOS

```
# Step 1: Using Homebrew (Recommended method): Open Terminal. Type the command `brew install node` and press Enter. If Homebrew is not installed, you need to install it first by running the following command in Terminal:
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
Alternatively, use the official installer: Visit the Node.js official website. Download the macOS .pkg installer. Open the downloaded .pkg file and follow the prompts to complete the installation.
# Step 2: Verify installation: Open Command Prompt (cmd) or your IDE terminal, and type `node -v` and `npm -v` to check if Node.js and npm are installed correctly.
```

### After installation, follow these steps:

```
# Step 1: Download the code package
# Step 2: Extract the code package
# Step 3: Open the code package with your IDE and navigate into the code directory
# Step 4: In the IDE terminal, run the command to install dependencies: npm i
# Step 5: In the IDE terminal, run the command to start the development server: npm run dev -- --host 127.0.0.1
# Step 6: if step 5 failed, try this command to start the development server: npx vite --host 127.0.0.1
```

### How to develop backend services?

Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY` from your Supabase project settings. Do not commit
`.env.local`. If you need a database, use the official Supabase service.

For hosted Supabase email confirmation, configure a verified SMTP provider in
the project dashboard. The settings in `supabase/config.toml` apply only to
a local Supabase stack and do not change hosted project email limits.

### Apply the school schema and seed data

The migrations are in the standard `supabase/migrations` folder and must be
deployed in timestamp order. Supabase CLI v3 targets local projects by default,
so the database scripts explicitly target the linked hosted project:

```powershell
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npm run seed
```

Use only the 20-character project reference before `.supabase.co` in
`VITE_SUPABASE_URL`—omit `https://` and `.supabase.co`. For example,
`https://abcdefghijklmnopqrst.supabase.co` maps to
`abcdefghijklmnopqrst`. The CLI requires the project's database password for
remote migrations; enter it when prompted, and do not put it in source control.
Review and confirm both hosted operations when the CLI prompts. `npm run seed`
applies migrations, creates missing Auth users, and then applies the configured
`supabase/seed.sql`. Use `npm run db:push` if you only want to apply migrations.
Automatic local seeding is disabled because the SQL fixtures depend on Auth
profiles; the `seed` command explicitly applies them to the linked project
after creating those profiles.

The idempotent SQL seed uses the ten schools listed in
`src/tasks/onboard-10-schools.log`. It creates tenants, branches, administrator
roles, and assignments, plus demo curricula, grading, academic calendars,
classrooms, students, enrollments, invoices, and audit entries. Student records
are explicitly synthetic and use `DEMO-` admission numbers; do not treat them
as real student data.

The all-in-one `npm run seed` command requires the hosted project URL and
service-role key in `.env` or the process environment. The Auth seeder loads
`.env` and accepts `VITE_SUPABASE_URL` as the project URL:

```powershell
$env:SUPABASE_URL = "https://your-project.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY = "your-service-role-key"
```

The Auth seeder skips existing users and creates new accounts with email
already confirmed, so it does not send confirmation emails. It writes generated
passwords to the git-ignored `seed-auth-credentials.local.json`; handle that
file as sensitive and distribute credentials securely. `npm run seed:auth`
can be run separately to create accounts only. The SQL fixtures require all
ten school administrator profiles, so `seed:platform-admin` alone is not
sufficient. Never put the service-role key or generated credentials in source
control.

To create a separate platform administrator in the same run, also set
`PLATFORM_ADMIN_EMAIL`, `PLATFORM_ADMIN_FIRST_NAME`, and
`PLATFORM_ADMIN_LAST_NAME`. The script only creates a new Auth user; if that
email already belongs to a non-platform user, it stops without elevating the
existing account. A platform administrator can view the school directory,
switch schools, and onboard schools; school seed accounts remain tenant admins.
Run `npm run seed:platform-admin` to create only the platform account, or
`npm run seed:auth` to create it alongside any missing school administrator
accounts. These account-only commands do not run the SQL fixtures.

```powershell
$env:PLATFORM_ADMIN_EMAIL = "admin@example.com"
$env:PLATFORM_ADMIN_FIRST_NAME = "Platform"
$env:PLATFORM_ADMIN_LAST_NAME = "Administrator"
npm run seed:platform-admin
```

If the seeder reports that `public.profiles` is missing from the schema cache,
check the hosted database in the SQL Editor:

```sql
select to_regclass('public.profiles');
```

If that returns `null`, apply the migrations above in order. If it returns
`public.profiles`, refresh PostgREST and retry:

```sql
notify pgrst, 'reload schema';
```

`public` is exposed by default in Supabase. If PostgREST still cannot find the
table after the cache reload, verify that `public` remains in the project's
Data API exposed schemas and that the migration's grants were applied.

## Finance foundation

The accounting foundation is managed by
`supabase/migrations/20261129182000_create_accounting_foundation.sql`. It adds
school-scoped fiscal years and periods, a seeded chart of accounts, cost
centres, immutable double-entry journals, and durable fee-payment records.
Issuing a fee invoice posts its receivable and generic fees income; recording a
payment stores its method and optional reference and posts the settlement and
receivable entries atomically. The Fees screen requires the `invoices`
permission, while ledger data is readable by staff granted the `finance`
permission.

The ledger currency is taken from the school's first branch, with KES as the
fallback. Currency conversion is not supported. Existing aggregate payment
balances are not reconstructed as historical payments. Outstanding invoices
that predate the ledger require an accountant-approved opening-balance
conversion before new payments can be recorded; complete that conversion
before relying on ledger reports.

## Co-curricular activities

The co-curricular schema is managed by
`supabase/migrations/20261129120000_create_cocurricular_module.sql`. It adds
school- and branch-scoped activities, their academic-term links, assigned staff,
term memberships, sessions and attendance, events and participants, and
achievements. Row-level policies use the `cocurricular` role permission; staff
assigned to an activity can manage its terms, memberships, sessions, attendance,
events, and achievements. Membership creation requires an active student, a
scheduled activity term, and available capacity.

The first UI slice is available under **Student life → Activities**. Admins and
staff with the `cocurricular` permission can create activities, schedule terms,
and enrol or withdraw active students. The migration must be applied before
using this page. The demo seed creates four sample activities per demo branch,
term history and memberships, plus a session, attendance, event, participants,
and an achievement for each sample activity.

Student/parent portals, session and event management screens, attendance entry,
reports, report-card integration, and event notifications are not yet wired to
the app. Parent visibility also needs a parent-to-student relationship, which
is not part of the current identity schema. Fee collection is managed
separately and is not part of the co-curricular module.

## Boarding foundation

The optional boarding foundation is managed by
`supabase/migrations/20261129193000_create_boarding_foundation.sql`. It adds
school-level enablement, single-gender hostels, rooms and beds, full-boarder and
day-student profiles, bed allocation history, and hostel staff assignments.
Active occupancy is derived from allocations; allocation changes and setup
actions are audited. Staff with the Boarding permission are limited to their
assigned hostels, while tenant-wide Boarding access is required to enable the
module and manage hostel and staff setup.

The first UI slice is available under **Student life → Boarding**. It supports
module enablement, hostel and room setup, bed status, student profiles,
allocations and transfers, bed swaps, and staff assignments. Day-only schools
can leave Boarding disabled. Weekly boarding, roll calls, exeats, fees, property
tracking, incidents, maintenance, parent/student views, and reports are not yet
implemented. Apply the migration before using the page; do not enable Boarding
until the school has granted the module permission to the appropriate roles.

## Learn More
