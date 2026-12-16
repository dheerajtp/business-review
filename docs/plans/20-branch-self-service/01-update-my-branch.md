# 20/01 — Migration: update_my_branch RPC

Plan folder: [`00-README.md`](00-README.md) · Model: Opus · Prerequisites: none · Parallel with: none

## Decisions you need
Q3 (the RPC) — run `grep -E '^\| Q3 ' 00-README.md`.

## Read first
- `supabase/migrations/20261127000001_branch_logins.sql`: `current_branch_id()` and the grant/revoke style (lines ~35–47).
- `supabase/migrations/20261005000001_init.sql`: the `branches` table checks (name 1–120, google_place_id 1–300) and `current_app_role()`.
- `supabase/tests/rls.sql`: the branch-login section near lines ~1880–1940 (how it inserts a user and profile, uses `pg_temp.as_user(...)`, asserts, cleans up) and the final `\echo 'ALL RLS TESTS PASSED'` line.

## Scope (files you own)
- `supabase/migrations/20261128000001_update_my_branch.sql` (new)
- `supabase/tests/rls.sql` (append one section before the "user without profile sees nothing" block; change nothing existing)

## Tasks
1. **RPC.** Create `public.update_my_branch(p_name text, p_google_place_id text) returns void`, `language plpgsql security definer set search_path = public`. Body: raise `forbidden` (errcode 42501) unless `public.current_app_role() = 'business_admin'` and `public.current_branch_id() is not null`; `p_name := btrim(coalesce(p_name,''))`, same for the place id; raise `invalid name` (22023) if the name length is not 1–120, `invalid place id` (22023) if the place id length is not 1–300; then `update public.branches set name = p_name, google_place_id = p_place where id = public.current_branch_id();`. `revoke all on function ... from public; grant execute on function ... to authenticated;`. Header comment: additive, refers to plan 20 Q3.
2. **Test section in `rls.sql`.** Reuse the Leaf Co fixtures (branch `...0003` Leaf Main, `...0004` Leaf Annex). Create a temporary branch login for Leaf Main with a new user id (e.g. `...b4`), then assert: (a) it can call `update_my_branch('Leaf Main 2','PLACE_NEW')` and the row for `...0003` changes while `...0004`, its `slug` and `is_active` do not; (b) empty and 121-char names raise 22023; (c) a company-wide business login (the existing `...b1` user) and a super admin both get `forbidden` 42501; (d) a no-profile user gets `forbidden`. Restore the branch name and place id and delete the temporary user at the end so later sections are unaffected.

## Done when
- SQL read twice against the source patterns; if no Postgres is available, say in `## Result` that it was NOT executed. If Docker is available, run the README Docker command and report "ALL RLS TESTS PASSED".
- `git diff --stat -- supabase` shows only the new migration and additions to `rls.sql`.
- Append `## Result`, noting the user must apply the migration.

## Result
- Added `supabase/migrations/20261128000001_update_my_branch.sql`: `public.update_my_branch(p_name text, p_google_place_id text) returns void`, security definer, `search_path = public`; `forbidden` (42501) unless role is business_admin and `current_branch_id()` is not null; trims both inputs; `invalid name` / `invalid place id` (22023); updates only name + google_place_id of `current_branch_id()`. Revoked from public, granted to authenticated.
- Appended section "update_my_branch: branch login edits own branch only" to `supabase/tests/rls.sql` just before "user without profile sees nothing" (temp user `...b4` on Leaf Main; checks own-branch update with trimming, slug/is_active kept, Leaf Annex untouched, empty / 121-char name and empty place id give 22023, `...b1`, super admin and no-profile user get 42501; restores Leaf Main / PLACE_LEAF1 and deletes `...b4`). No existing lines changed (0 removed lines in the rls.sql diff).
- SQL execution: NOT RUN. `psql` is not installed and the Docker daemon is not running (`docker info` fails), so the README test command could not run. Both files were re-read against `current_branch_id()` / `set_branch_keywords` patterns and the `branches` checks.
- `git diff --stat -- supabase`: `rls.sql` additions only, plus the new untracked migration. `supabase/functions/create-business-admin/index.js` also shows as modified, but that was already uncommitted before this slice (plan 19), not touched here.
- The user must apply the migration (`supabase db push` or equivalent) and run the Docker rls.sql test command to confirm `ALL RLS TESTS PASSED`.
- For dependents: call it as `supabase.rpc('update_my_branch', { p_name, p_google_place_id })`; error messages are `forbidden`, `invalid name`, `invalid place id`.
