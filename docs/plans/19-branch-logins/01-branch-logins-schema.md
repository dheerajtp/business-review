# 19/01 — Migration: branch-scoped profiles, RLS narrowing, keyword RPC guards, list RPC

Plan folder: [`00-README.md`](00-README.md) · Model: Opus · Prerequisites: none · Parallel with: none

## Decisions you need
Z1 (profiles.branch_id), Z2 (helper), Z3 (RLS), Z4 (keyword RPCs), Z5 (list RPC) — run `grep -E '^\| Z[1-5] ' 00-README.md`.

## Read first
- `supabase/migrations/20261005000001_init.sql`: `profiles` table (~line 30), `current_company_id()` (~104) and its grants, policies `branches_own`, `feedback_own`.
- `supabase/migrations/20261118000001_keyword_library.sql`: policy `branch_keywords_own` (~line 133) and the whole `set_branch_keywords` function (~140 to its end, including its grants).
- `supabase/migrations/20261120000001_company_keywords.sql`: the whole `set_company_keywords` function and its grants.
- `supabase/migrations/20261005000003_list_business_admins.sql`: the function to re-create.
- Latest migration name: `20261126000001_ai_models.sql`; yours is `20261127000001_branch_logins.sql`.

## Scope (files you own)
- `supabase/migrations/20261127000001_branch_logins.sql` (new)
- any existing SQL test file under `supabase/` that asserts RLS or these functions (extend it; if none exists, add none)

## Tasks
1. **Column and check (Z1).** `alter table public.profiles add column branch_id uuid references public.branches(id) on delete cascade;` plus `check (branch_id is null or role = 'business_admin')`. Add a `before insert or update` trigger function that raises `'branch does not belong to company'` (errcode 23514) when `branch_id` is not null and that branch's `company_id` differs from `profiles.company_id`.
2. **Helper (Z2).** `current_branch_id()` mirroring `current_company_id()` exactly (security definer, stable, `set search_path = public`, `revoke all ... from public`, `grant execute ... to authenticated`).
3. **RLS (Z3).** `drop policy` then `create policy` for `branches_own` (row `id`), `feedback_own` (row `branch_id`) and `branch_keywords_own` (row `branch_id`), each keeping its current condition and adding `and (public.current_branch_id() is null or <branch column> = public.current_branch_id())`. Keep the same policy names, commands and roles.
4. **Keyword RPCs (Z4).** `create or replace` both functions with their full existing bodies unchanged except: in `set_branch_keywords`, after the existing company check add: if `v_role = 'business_admin' and public.current_branch_id() is not null and p_branch_id is distinct from public.current_branch_id()` raise `forbidden` (42501). In `set_company_keywords`, after the company check: if `v_role = 'business_admin' and public.current_branch_id() is not null` raise `forbidden` (42501). Signatures must stay identical so no overload appears; keep the existing grants/revokes.
5. **List RPC (Z5).** `drop function public.list_business_admins(uuid);` then re-create returning `(user_id, email, created_at, last_sign_in_at, branch_id uuid, branch_name text)`, left-joining `public.branches` for the name, same where/guard, same `revoke`/`grant`.
6. **Header.** Start the file with a short comment saying it is additive and what each section does. One transaction is fine.

## Done when
- The SQL parses: if Docker/local Supabase is available run `supabase db reset` or `supabase db lint`; otherwise read the file twice against the source functions and state in `## Result` that it was NOT executed.
- No existing policy, function body or signature changed except as listed (show the `git diff --stat` in Result).
- Existing company-wide logins (`branch_id is null`) are unaffected by every new condition.
- Append `## Result`, including that the user must apply the migration.

## Result
**Changed**
- `supabase/migrations/20261127000001_branch_logins.sql` (new): header; `profiles.branch_id` + check `profiles_branch_only_business_admin`; trigger `profiles_branch_matches_company` (raises `branch does not belong to company`, 23514); `current_branch_id()` (same grants as `current_company_id()`); `branches_own` / `feedback_own` / `branch_keywords_own` dropped and re-created with the added `current_branch_id() is null or ...` clause; `set_branch_keywords` / `set_company_keywords` `create or replace` with only the guard added (diffed against the source bodies: the only differences are `or replace` and the new `if` block); `list_business_admins` dropped and re-created with `branch_id, branch_name` (left join branches).
- `supabase/tests/rls.sql`: new section "branch logins" before "user without profile": cross-company branch rejected (23514), super admin with branch rejected, list RPC branch name / null, branch login sees one branch and only its feedback/picks, sibling-branch and company keyword writes forbidden, own-branch write allowed (rolled back), company-wide login unaffected, cleanup.

**Checks**
- `git diff --stat -- supabase` → `supabase/tests/rls.sql | 53 +++` (additions only) plus the new untracked migration. No existing migration edited.
- SQL execution: NOT RUN. No `supabase` CLI, no `psql`, and the Docker daemon is not running, so neither `supabase db reset` nor the README test command (`cat supabase/tests/00_stubs.sql supabase/migrations/*.sql supabase/tests/rls.sql | docker exec -i fb_pg psql ...`) could run. File was re-read against the source functions instead.
- Company-wide logins (`branch_id is null`): every new condition is `current_branch_id() is null or ...`, so they pass unchanged.

**For the next slices / user**
- The user must apply the migration (`supabase db push` or equivalent) and should run the README Docker test command to confirm `ALL RLS TESTS PASSED`.
- `list_business_admins` now returns `user_id, email, created_at, last_sign_in_at, branch_id, branch_name`.
- Deleting a branch cascades to delete its branch-scoped profile (Z1 `on delete cascade`).
