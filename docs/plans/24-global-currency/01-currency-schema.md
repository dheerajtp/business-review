# 24/01 — Migration: global currency

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: none · Parallel with: none (migration)

## Decisions you need
J1 (table), J2 (set_currency), J3 (payments use it), J4 (3 decimals, activity entity) — run `grep -E '^\| J(1|2|3|4) ' 00-README.md`.

## Read first
- `supabase/migrations/20261129000001_payments.sql`: the `payments` table (lines ~10–25, amount and currency columns), `payment_snapshot` (~line 80), the whole `record_payment` (~100–150) and `update_payment` (~156–205) including their revoke/grant lines.
- `supabase/migrations/20261130000001_activity_and_company_delete.sql`: the `activity_log` table (entity check at line 30) and the `activity_company_changes` trigger (how `actor_email` is looked up).
- `supabase/migrations/20261121000001_ai_review.sql` lines 9–16 and 36–40: the singleton-table + RLS pattern to copy.
- `supabase/tests/rls.sql`: the payments sections, lines ~2020–2210 (grep `record_payment`), and where `activity_log` assertions live (~2330+).

## Scope (files you own)
- `supabase/migrations/20261204000001_global_currency.sql` (new)
- `supabase/tests/rls.sql` (update the existing currency assertions listed in Task 6; append new ones before the final `\echo 'ALL RLS TESTS PASSED'`)

## Tasks
1. **Table (J1).** Create `app_settings` with the columns and checks from J1, enable RLS, revoke/grant, super-admin select policy, seed one row `insert into public.app_settings (id) values (true);`.
2. **Payments columns (J3, J4).** `alter table public.payments alter column amount type numeric(12,3);` drop the currency check constraint by looking it up in `pg_constraint` (`conrelid = 'public.payments'::regclass`, `contype = 'c'`, definition containing `currency`) in a `do $$` block, then `alter table public.payments add constraint payments_currency_check check (currency ~ '^[A-Z]{3}$');` and `alter column currency set default 'KWD'`.
3. **Activity entity (J4).** Drop the `activity_log` entity check the same way (definition contains `entity`), re-add as `check (entity in ('company','branch','login','setting'))`.
4. **`record_payment` / `update_payment` (J3).** `create or replace` both, copied exactly from the payments migration with only these changes: `p_amount := round(p_amount, 3)`; delete the `p_currency is null or p_currency not in (...)` check; `record_payment` inserts `(select s.currency_code from public.app_settings s)` as the currency instead of `p_currency`; `update_payment` no longer sets `currency` in its `update` (the row keeps its currency; its snapshot before/after then show the same currency). Keep the signatures (`p_currency text` stays, unused: comment `-- p_currency is ignored: the global currency applies (plan 24)`), the grants and every other check.
5. **`set_currency` (J2, J4).** As J2: forbidden check first, trim, `upper(btrim(p_code))`, validate against the J1 shapes (`invalid currency` for the code, `invalid symbol` for the symbol, both 22023), read the old row, update, and when either value changed insert the `activity_log` row exactly as J4 (changes object built only from changed fields). `revoke all ... from public, anon; grant execute ... to authenticated;`.
6. **Tests.** Update existing assertions in the payments sections that the new rules change: the `'invalid currency'` expectation for a bad currency in `record_payment` (replace it with an assertion that `record_payment(leaf, 10, 'ZZZ', ...)` succeeds and stores `KWD`); the `0.004` amount case (now valid at 3 decimals: use `0.0004` for the "rounds to zero" case); the `1234.567` / `1234.57` rounding assertion (now `1234.567`); the currency expectations in the create/update/snapshot assertions (`'AED'` → `'KWD'`, and after an update with `'INR'` still `'KWD'`). Append new assertions: seed row is `KWD`/`KD`; company login, branch login and no-profile user cannot select `app_settings` (0 rows) and `set_currency` raises `forbidden` 42501; super admin `set_currency(' aed ', ' د.إ ')` stores `AED` and the trimmed symbol and writes one `setting` activity row with the right `changes`; calling it again with the same values writes none; `'EURO'`, `'e1'` and `''` raise `invalid currency`; an empty symbol and a 7-character symbol raise `invalid symbol`; after changing to AED a new `record_payment` stores `AED` while an older payment keeps `KWD`. Restore the setting to `KWD`/`KD` and delete any rows you create before the end of your section.

## Done when
- The SQL parses (re-read twice against the source functions; no psql or Docker here, so say NOT executed in `## Result`).
- `git diff --stat -- supabase` shows only the new migration and `rls.sql` changes confined to the assertions named in Task 6 plus appended ones. Do not apply anything to any database. Append `## Result`, listing every existing assertion you changed.

## Result
- Added `supabase/migrations/20261204000001_global_currency.sql`: app_settings (seeded KWD/KD), payments amount numeric(12,3) + currency check/default, activity_log entity check with 'setting', `create or replace` record_payment/update_payment (copied from payments migration; grants preserved by replace), set_currency.
- Edited `supabase/tests/rls.sql`. Existing assertions changed: `0.004` -> `0.0004` rounds-to-zero case; the `XYZ` "invalid currency" block removed (replaced by `record_payment(..., 'ZZZ', ...)` in the super-admin section, asserting stored `KWD`); `1234.567` assertions now `1234.567` (stored and snapshot); `'AED'` -> `'KWD'` in recorded-fields, created snapshot and before snapshot; `'INR'` -> `'KWD'` in updated-fields and after snapshot. Appended a "set_currency (plan 24)" section before `ALL RLS TESTS PASSED` (own temp leaf3 branch + b5 login, cleaned up; setting restored to KWD/KD).
- Checks: SQL NOT executed (no psql/Docker); only re-read against the sources. rls.sql NOT run.
- Note: the new test section creates/deletes branch 30..05 and user b5 again, after the earlier payments cleanup.
