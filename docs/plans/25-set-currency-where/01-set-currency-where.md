# 25/01 — Migration: set_currency with WHERE

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: none · Parallel with: none (migration)

## Decisions you need
I1 (the fix), I2 (comments) — run `grep -E '^\| I(1|2) ' 00-README.md`.

## Read first
- `supabase/migrations/20261204000001_global_currency.sql`: the whole `set_currency` function (section 5) and its revoke/grant lines.
- `supabase/tests/rls.sql`: grep `set_currency` and find the start of the first `set_currency` test section.

## Scope (files you own)
- `supabase/migrations/20261205000001_set_currency_where.sql` (new)
- `supabase/tests/rls.sql` (add one comment line only)

## Tasks
1. **Migration.** Copy `set_currency` exactly from the plan 24 migration as `create or replace function public.set_currency(p_code text, p_symbol text) returns void ...`, changing only the update statement to end with `where id;`. Keep the revoke/grant lines. Header comment (3 lines max): Supabase's API layer runs with `safeupdate`, so every UPDATE/DELETE inside a function needs a WHERE; the plan 24 version had none, so Save on `/admin/settings` failed.
2. **Comment.** In `rls.sql`, one line above the first `set_currency` test section: `-- SQL runs without safeupdate here; every UPDATE/DELETE in an RPC still needs a WHERE (plan 25).` No other change.

## Done when
- `diff` the function body against the plan 24 migration shows only the added `where id`. No psql here: say NOT executed. `git diff --stat -- supabase` shows only the new migration and one added line in `rls.sql`. Do not apply anything. Append `## Result`.

## Result
- Added `supabase/migrations/20261205000001_set_currency_where.sql` (3-line header, `create or replace`, update ends `where id;`, same revoke/grant). Added one comment line above the plan 24 section in `supabase/tests/rls.sql`.
- diff vs plan 24 body: only `create` -> `create or replace` and `where id`. `git diff --stat -- supabase`: rls.sql 1 insertion.
- NOT executed: no psql/Docker; nothing applied to any database.
