# Workspace Agent Instructions

## Mandatory Schema Migration & Database Update Rule

Whenever changes are made to the database schema (tables, columns, constraints, indexes, RLS policies, views, RPC functions, or seed data):

1. **Create a timestamped migration** in `client/supabase/migrations/` (for example `YYYYMMDDHHMMSS_description.sql`). When adding new tables, columns, or RPCs exposed through PostgREST, ensure grants are applied and issue `notify pgrst, 'reload schema';` so the API schema cache refreshes.
2. **Keep client types, queries, mock client, and seed data in sync**:
   - `client/src/types/types.ts`
   - `client/src/lib/api.ts`
   - `client/src/lib/mock-supabase.ts`
   - `client/supabase/seed.sql` (when demo/seed fixtures are affected)
3. **Always migrate the schema and update the database immediately after schema changes**:
   - Apply pending migrations to the linked Supabase database:
     ```bash
     npm --workspace=client run db:push
     ```
     (executes `npx supabase db push --remote` inside `client/`)
   - When seed data or auth seed accounts also need to be synced:
     ```bash
     npm --workspace=client run seed
     ```
     (executes `db:push`, `seed:auth`, and `npx supabase db push --include-seed --remote`)
4. **Required credentials & security**:
   - Remote database commands require authentication (`npx supabase login` or `SUPABASE_ACCESS_TOKEN`), the project database password (`SUPABASE_DB_PASSWORD` or interactive prompt), and for `seed:auth`, `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` in `client/.env` (never commit `.env` or generated credential files).
   - If the required Supabase credentials or network access are unavailable in the execution environment, stop and report the exact missing credential/blocker—never claim the remote database was updated without a successful push.

## Verification

Before concluding changes:
- Run `npm run typecheck`
- Run `npm run test`
- Run `npm run build`
- Run ESLint on modified files (`npm --workspace=client exec -- eslint <files>`)
