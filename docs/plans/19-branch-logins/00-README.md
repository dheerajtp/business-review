# 19 — Branch-scoped business logins

Master plan: none · Builds on: [`../17-create-keyword-in-picker/00-README.md`](../17-create-keyword-in-picker/00-README.md) (branch keyword override) · Amends: the company-wide Business Admin login from the original schema (`profiles`, `create-business-admin`, `list_business_admins`)

## Goal
- A Super Admin can create a login for ONE branch (e.g. Apple BKC — Mumbai) as well as for the whole company.
- A branch login sees only that branch's feedback and can set only that branch's keyword override.
- Saving a new branch offers to create its login right away.
- Existing company-wide logins keep working unchanged.

## Decisions (already made; do not revisit)
| # | Decision |
| --- | --- |
| Z1 | **Scope lives on the profile.** New migration `20261127000001_branch_logins.sql` adds `profiles.branch_id uuid references public.branches(id) on delete cascade` (nullable). `check (branch_id is null or role = 'business_admin')`. A trigger or composite check guarantees the branch belongs to `profiles.company_id` (reject otherwise). `branch_id null` = company-wide login (today's behaviour). Additive only; no data change. |
| Z2 | **Helper.** `public.current_branch_id()` (security definer, `stable`, `set search_path = public`, same grants as `current_company_id()`) returns `profiles.branch_id` for `auth.uid()`. |
| Z3 | **RLS narrowing.** Re-create `branches_own`, `feedback_own` and `branch_keywords_own` so a business admin passes only if the company matches AND (`current_branch_id() is null` OR the row's branch is `current_branch_id()`). `branch_stats` and `dashboard_stats` are security-invoker, so they narrow automatically. |
| Z4 | **Keyword RPCs.** `set_branch_keywords`: a business admin with a `current_branch_id()` may only write that branch (`forbidden` / 42501 otherwise). `set_company_keywords`: raises `forbidden` / 42501 for any login with a `current_branch_id()`. Both keep every existing check and signature (use `create or replace`; no new overload). |
| Z5 | **List RPC.** `list_business_admins(p_company_id)` keeps its signature but its return table gains `branch_id uuid, branch_name text` (drop and re-create the function; same super-admin-only guard, same grants). |
| Z6 | **Edge function.** `create-business-admin` accepts optional `branch_id` (UUID). When present it must exist, be active or not, and belong to `company_id` (else 400 `Branch does not belong to this company`); it is written to `profiles.branch_id`. Still super-admin only; the user is rolled back if the profile insert fails. Redeploy is a MANUAL step. |
| Z7 | **Add-login form.** `AdminLoginForm` gets optional props `branches` and `initialBranchId`. A "Can see" select: "Whole company" (value empty) plus one option per branch; the helper text and the success message name the chosen scope. Default is `initialBranchId` or whole company. |
| Z8 | **Logins list.** `LoginList` shows a scope pill per row: "Whole company" or the branch name. The empty-state copy becomes "Create a login so this company or one of its branches can see its own feedback." |
| Z9 | **New-branch prompt.** `BranchForm` calls `onSaved(newRow)` with the inserted branch row (only for a new branch, not an edit). `CompanyDetailPage` then opens `AdminLoginForm` preselected to that branch with a heading line "Create a login for {branch}? You can skip this." and a "Skip" button. Skipping leaves everything as today. |
| Z10 | **Branch login UI.** `AuthProvider` also selects `branch_id` into `profile`. For a profile with `branch_id`: `/business` Keywords hides the "Company keywords" card and lists only its own branch (RLS already returns just that one; the page must not rely on `companies[0]`-style company-only copy); `FeedbackListPage` hides the branch filter when only one branch is visible; the profile menu role label reads "Branch admin". |
| Z11 | **Out of scope (later).** Moving a login between branches, editing or deleting logins, password reset, branch logins for question requests (that table stays company-scoped and is not exposed in the business UI). |

## Status
- [x] 01 — Migration: branch_id on profiles, RLS narrowing, keyword RPC guards, list RPC (reviewed, NOT executed: no supabase CLI, Docker or psql; user must apply it and run rls.sql)
- [x] 02 — Edge function and admin UI: branch picker, scope pills, new-branch prompt (web build passes; function and SQL not executed)
- [x] 03 — Business-side UI for branch logins (web build re-run after 02: passes)

## Dependencies and parallel tracks
| Slice | Prerequisites | Parallel with | Model | Files touched |
| --- | --- | --- | --- | --- |
| 01 | none | none (schema runs alone) | Opus | `supabase/migrations/20261127000001_branch_logins.sql` (new), any existing RLS test file under `supabase/` if present |
| 02 | 01 | 03 | Sonnet | `supabase/functions/create-business-admin/index.js`, `web/src/admin/AdminLoginForm.jsx`, `web/src/admin/LoginList.jsx`, `web/src/admin/BranchForm.jsx`, `web/src/admin/CompanyDetailPage.jsx` |
| 03 | 01 | 02 | Sonnet | `web/src/auth/AuthProvider.jsx`, `web/src/business/KeywordsPage.jsx`, `web/src/shared/FeedbackListPage.jsx`, `web/src/layout/ProfileMenu.jsx` |

**Rules for every slice:** read `CLAUDE.md` and `.ai/ENGINEERING_RULES.md` first; additive migration only (no destructive schema change); no new dependency; no secrets in code; no commits; `cd web && npm run build` must pass for web slices; append `## Result`. Applying the migration and redeploying the function are MANUAL steps the user runs.

## Acceptance checklist
- [ ] Add business login on a company with branches shows a "Can see" select; choosing Apple BKC creates a login that appears in the list with the "Apple BKC — Mumbai" pill.
- [ ] Creating a login with a branch from another company is rejected.
- [ ] Saving a New branch opens the login prompt preselected to it; Skip closes it without creating anything.
- [ ] Signed in as the BKC login: /business shows only BKC feedback; the Saket branch, its feedback and stats are not visible; a direct query for Saket rows returns nothing.
- [ ] That login can set the BKC keyword override, cannot see or save Company keywords, and `set_branch_keywords` on Saket fails with forbidden.
- [ ] Existing company-wide logins still see all branches and can edit company keywords.
- [ ] Browser, SQL and deploy checks are MANUAL until run.
