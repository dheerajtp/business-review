# 22/01 — Migration: activity log, triggers, delete_company, list_activity, payment_activity FK drop

Plan folder: [`00-README.md`](00-README.md) · Model: Opus · Prerequisites: none · Parallel with: none

## Decisions you need
D4 (delete_company), D5 (FK drop), D6 (activity_log), D7 (triggers), D9 (list_activity) — run `grep -E '^\| D(4|5|6|7|9) ' 00-README.md`.

## Read first
- `supabase/migrations/20261129000001_payments.sql`: the `payment_activity` table, `payment_snapshot`, and the RPC style (`forbidden` first, `security definer`, `set search_path = public`, revoke/grant pattern, `actor_email` lookup from `auth.users`).
- `supabase/migrations/20261127000001_branch_logins.sql`: `profiles` columns (`user_id`, `company_id`, `branch_id`), the `profiles_branch_matches_company` trigger.
- `supabase/migrations/20261005000001_init.sql`: `companies` and `branches` columns; `supabase/migrations/20261117000001_taxonomy.sql` for `companies.subcategory_id`.
- `supabase/tests/rls.sql`: `pg_temp.as_user(...)` (~line 101), how fixtures are inserted (companies ~line 90, Leaf Co ~line 520, fixture payments `70000000-...-f1..f3`), the "payments" sections at the end, and the final `\echo 'ALL RLS TESTS PASSED'`.
- All tables that reference `companies` or `branches` (verified in production): `branches`, `company_keywords`, `feedback_submissions`, `payment_activity` (FK to drop), `payments`, `profiles` (company_id); `branch_keywords`, `feedback_submissions`, `payment_branches`, `profiles` (branch_id, on delete cascade). Profiles reference `auth.users` with on delete cascade.

## Scope (files you own)
- `supabase/migrations/20261130000001_activity_and_company_delete.sql` (new)
- `supabase/tests/rls.sql` (append sections before the final `\echo 'ALL RLS TESTS PASSED'`; change nothing existing; the appended sections must clean up everything they create)

## Tasks
1. **FK drop (D5).** `do $$ ... $$` block: find the constraint on `public.payment_activity` whose `conrelid` is that table and `confrelid = 'public.companies'::regclass` via `pg_constraint`, and `execute format('alter table public.payment_activity drop constraint %I', ...)`. Raise a notice if none found.
2. **Table (D6).** Create `activity_log` exactly as D6 (no FKs, checks, both indexes, RLS, revoke/grant, super-admin select policy).
3. **Triggers (D7).** One trigger function per table (`activity_company_changes()`, `activity_branch_changes()`), `security definer set search_path = public`, `revoke all ... from public, anon, authenticated`. `AFTER INSERT OR UPDATE ... FOR EACH ROW`. Build `changes` jsonb only from changed fields, comparing with `is distinct from`. Update rules: `is_active` true→false → one `archived` row; false→true → one `restored` row; any changed tracked field (`name`, `subcategory_id` for companies; `name`, `google_place_id` for branches) → one `edited` row with `{"changes": {...}}`. Write nothing when nothing tracked changed. `actor_id = auth.uid()`; `actor_email = (select email from auth.users where id = auth.uid())`. For branches, `company_id` and `company_name` come from the parent company. Note `updated_at`-style columns are not tracked.
4. **delete_company (D4).** Exactly as D4: checks in the stated order and with the stated codes; compute counts (`branches`, `logins` = profiles with that company_id, `feedback`, `payments`) and the list of branch names before deleting; delete in the stated order; delete auth users of the company's login profiles (`delete from auth.users where id in (select user_id from public.profiles where company_id = p_company_id)`); insert the `activity_log` row. The deletion happens with the company's own triggers not firing (the triggers are insert/update only).
5. **list_activity (D9).** As D9: union `activity_log` and `payment_activity`; payment rows get `entity = 'payment'`, `entity_id = payment_id`, `entity_name = null`; `company_name` for payment rows = `coalesce((select name from public.companies c where c.id = pa.company_id), (select al.company_name from public.activity_log al where al.company_id = pa.company_id and al.entity = 'company' and al.action = 'deleted' limit 1))`. Filters and ordering as D9, `p_limit` clamped with `least(greatest(coalesce(p_limit, 50), 1), 200)`. `revoke all ... from public, anon; grant execute ... to authenticated`.
6. **Tests in `rls.sql`.** Use a throwaway company with two branches, a login profile (and its `auth.users` row), a branch login, feedback rows, a payment and company/branch keywords, all created and removed by your section. Cover (acceptance rows 1–4): the three `delete_company` failures (forbidden for company login, branch login and no-profile user; `company must be archived`; `name does not match`) leave every row intact; a successful delete removes the branches, feedback, payments, keywords, profiles, auth users and company, and writes one `company`/`deleted` row with the right counts and names; `payment_activity` rows for the deleted company still exist and `list_activity()` returns them with the deleted company's name; trigger rows: insert company → `created`; change name → `edited` with from/to; archive → `archived`; restore → `restored`; a no-op update writes none; insert and edit a branch likewise, with company name; `activity_log` is unreadable and `list_activity` raises `forbidden` for company logins, branch logins and no-profile users; `list_activity` filters (`p_entity`, `p_company_id`, `p_limit`, `p_before`) and newest-first order.
7. **Production check note.** Deleting from `auth.users` inside the definer function must be validated: say in `## Result` that this was not executed, and that the orchestrator should test it with a rolled-back transaction on a throwaway company before the first real delete.

## Done when
- The SQL parses and was read twice against the source definitions; if Postgres or Docker is available run the README Docker test and report "ALL RLS TESTS PASSED", otherwise state in `## Result` it was NOT executed.
- `git diff --stat -- supabase` shows only the new migration and additions to `rls.sql` (no removed lines).
- Append `## Result`, noting the manual apply, the function redeploy order (D12) and that `delete_company` is irreversible.

## Result
Changed:
- `supabase/migrations/20261130000001_activity_and_company_delete.sql` (new): D5 FK drop via `pg_constraint` lookup (notice if none), D6 `activity_log` (+ 2 indexes, RLS, super-admin select policy, select-only grant), D7 `activity_company_changes()` / `activity_branch_changes()` triggers (AFTER INSERT OR UPDATE, definer, revoked from public/anon/authenticated), D4 `delete_company(uuid, text)`, D9 `list_activity(text, uuid, int, timestamptz)`.
- `supabase/tests/rls.sql`: appended sections before the final `\echo` (throwaway "Doom Co" `...d1` with branches `doom1`/`doom2`, logins `...d1` / `...d2`, feedback, a payment via `record_payment`, company/branch keywords). Covers acceptance rows 1-4, plus `update_my_branch` logged with the branch login's email. Cleans up its own `activity_log` / `payment_activity` rows. Nothing existing changed.

Checks:
- SQL executed: NOT RUN. No psql/postgres here, the Docker daemon is not running, and no offline SQL parser is installed. Both files were read twice against the source definitions (init, taxonomy, branch_logins, keyword tables, update_my_branch, payments).
- `git diff --stat -- supabase` → only `rls.sql` changed (+551, includes plan 21's uncommitted additions), 0 removed lines; the new migration is untracked.

Notes for the orchestrator / next slices:
- Manual apply: the migration must be applied by hand (plan 21's migration is already live; this is the next one). D12 order: apply the migration first, THEN redeploy `create-business-admin`.
- `delete_company` is irreversible. Its `delete from auth.users` inside a definer function owned by the migration role has NOT been checked against real Supabase (the role may lack delete rights on `auth.users`, or auth-schema FKs may block it). Before the first real delete, test it in a rolled-back transaction (`begin; ... rollback;`) on a throwaway archived company.
- Triggers also log the existing test fixtures' inserts/updates. Only "Doom Co" rows are cleaned up in the test. Archive/restore rows have `details = {}`.
- `list_activity` returns `at` (not `created_at`). Payment rows: `entity = 'payment'`, `entity_name` null, `action` in created/updated/deleted.

Follow-up fix: `list_activity` now maps payment_activity's `updated` to `edited` (CASE in the payment branch of the union), so the UI sees the same action word as company/branch rows.
The rls.sql list_activity assertions were checked: none expects a payment row's action to be `updated`, so no test change was needed (direct `payment_activity` reads are untouched).
DeleteCompanyDialog's confirm input now has `className="input"`. Still NOT RUN: no psql or Docker here, so this is by re-read only.
