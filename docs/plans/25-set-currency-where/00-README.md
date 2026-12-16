# 25 — Fix set_currency: UPDATE requires a WHERE clause

Builds on: [`../24-global-currency/00-README.md`](../24-global-currency/00-README.md) · No `docs/PLAN.md` exists, so nothing to register.

## Goal
- Saving the currency on `/admin/settings` works. Today it fails with `UPDATE requires a WHERE clause`.
- **Cause:** Supabase's API layer loads the `safeupdate` guard, which rejects any UPDATE or DELETE without a WHERE. `set_currency` runs `update public.app_settings set ...;` on the singleton row. The earlier dry runs went through the SQL console, which does not load the guard, so they passed.
- A scan of every UPDATE and DELETE in migrations from plan 19 on found no other statement without a WHERE.

## Decisions (already made; do not revisit)
| # | Decision |
| --- | --- |
| I1 | **Fix.** New migration `20261205000001_set_currency_where.sql` re-creates `public.set_currency(text, text)` with `create or replace`, byte-for-byte the plan 24 body except the update becomes `update public.app_settings set currency_code = p_code, currency_symbol = p_symbol, updated_at = now() where id;` (`id` is the boolean singleton key, so `where id` matches the one row). Same grants as before (`create or replace` keeps them). Never edit the applied migration. |
| I2 | **Guard against repeats.** Header comment in the new migration explaining the `safeupdate` rule, and one `rls.sql` comment line above the existing `set_currency` tests: "SQL runs without safeupdate here; every UPDATE/DELETE in an RPC still needs a WHERE". No new test (the guard is not loaded in `rls.sql`). |
| I3 | **Verify.** After the user approves applying, the orchestrator applies the migration and checks that `pg_get_functiondef('public.set_currency'::regproc)` contains `where id`. The real proof is manual: the user clicks Save on `/admin/settings` (the SQL console cannot reproduce the guard). |

## Status
- [x] 01 — Migration: set_currency with WHERE (Sonnet, alone) (reviewed, NOT executed; not applied yet)

## Dependencies and parallel tracks
| Slice | Prerequisites | Parallel with | Model | Files touched |
| --- | --- | --- | --- | --- |
| 01 | none | none (migration) | Sonnet | `supabase/migrations/20261205000001_set_currency_where.sql`, `supabase/tests/rls.sql` (one comment line) |

**Rules for every slice:** do not apply anything to any database; do not edit the plan 24 migration.

## Acceptance checklist
- [ ] `pg_get_functiondef('public.set_currency'::regproc)` contains `where id`.
- [ ] Saving the currency on `/admin/settings` succeeds, shows "Saved", and the Activity page shows a "Settings" row for the change.
- [ ] Setting it back to `KWD` / `KD` works.
