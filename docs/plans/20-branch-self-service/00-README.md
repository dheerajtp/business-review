# 20 — Branch login: verify isolation, add "My branch" page

Master plan: none · Builds on and amends: [`../19-branch-logins/00-README.md`](../19-branch-logins/00-README.md) (Z3, Z10)

## Goal
- A branch login (e.g. mumbai@gmail.com for Apple BKC — Mumbai) sees only its own branch's reviews. Reported: it saw other branches' reviews.
- A branch login can edit its own branch's name and Google place ID and open its NFC & QR, from a "My branch" page.

## Decisions (already made; do not revisit)
| # | Decision |
| --- | --- |
| Q1 | **Leak: diagnose, do not mask.** The repo's RLS is correct on paper: `feedback_own` and `branches_own` (migration `20261127000001_branch_logins.sql`) already limit a login to `current_branch_id()`, and no other policy exists on `feedback_submissions` or `branches` (grep-verified). So the likely cause is that the policy part of that migration is not live in the user's database (e.g. only part of it was run). No client-side filtering is added, because it would hide the symptom while the data stays readable through the API. The README "Isolation check" below is a MANUAL runbook; if it passes and the leak persists, stop and report. |
| Q2 | **Isolation check (MANUAL, SQL editor).** (a) `select policyname, qual from pg_policies where tablename in ('feedback_submissions','branches') and policyname in ('feedback_own','branches_own');` — each `qual` must mention `current_branch_id()`. (b) `select p.user_id, p.role, p.company_id, p.branch_id from profiles p join auth.users u on u.id = p.user_id where u.email = 'mumbai@gmail.com';` — `branch_id` must be the Mumbai branch id. (c) If (a) shows old policies, apply the policy section of the migration; if the whole migration is missing, apply the file. |
| Q3 | **Branch self-edit goes through an RPC, not a table policy.** New migration `20261128000001_update_my_branch.sql`: `public.update_my_branch(p_name text, p_google_place_id text) returns void`, `security definer`, `set search_path = public`. It raises `forbidden` (42501) unless `current_app_role() = 'business_admin'` and `current_branch_id() is not null`; trims both inputs; raises `invalid name` / `invalid place id` (22023) when the trimmed name is not 1–120 chars or the place id is not 1–300; then `update public.branches set name = ..., google_place_id = ... where id = public.current_branch_id()`. It cannot touch slug, `is_active` or `company_id`. `revoke all ... from public; grant execute ... to authenticated;`. No table grant or policy change. |
| Q4 | **My branch page.** Route `/business/branch` inside the existing `RequireRole role="business_admin"` group; new `web/src/business/BranchPage.jsx`. Loads its own branch with `supabase.from('branches').select('id,company_id,name,slug,google_place_id,is_active').maybeSingle()` (RLS returns just that one). Shows name, place ID (editable, same labels, hint and `maxLength` as `BranchForm`), a Save button calling `supabase.rpc('update_my_branch', ...)`, and an "NFC & QR" button opening `BranchQr` (`web/src/admin/BranchQr.jsx`, props `branch`, `onClose`). Archived branch shows a muted note and no editing. |
| Q5 | **Sidebar.** For a profile with `branch_id`, the BUSINESS group "Set up" also contains `['/business/branch', 'My branch', 'companies', false]`; company-wide logins do not see it. Reuse the existing `companies` icon; do not add an icon. Role label in the profile menu is unchanged. |
| Q6 | **Out of scope (later).** Archive/restore by the branch login, slug changes, adding branches, password change, editing other branches. |

## Status
- [x] 01 — Migration: `update_my_branch` RPC (with an rls.sql test) (reviewed, NOT executed: no psql or Docker; user must apply it and run rls.sql)
- [x] 02 — "My branch" page, route and sidebar link (web build passes; save untested until migration is applied)

## Dependencies and parallel tracks
| Slice | Prerequisites | Parallel with | Model | Files touched |
| --- | --- | --- | --- | --- |
| 01 | none | none (schema runs alone) | Opus | `supabase/migrations/20261128000001_update_my_branch.sql` (new), `supabase/tests/rls.sql` (append a section) |
| 02 | 01 | none | Sonnet | `web/src/business/BranchPage.jsx` (new), `web/src/App.jsx`, `web/src/layout/Sidebar.jsx` |

**Rules for every slice:** read `CLAUDE.md` and `.ai/ENGINEERING_RULES.md` first; additive only; no new dependency; no commits; `cd web && npm run build` for web slices; append `## Result`. Applying the migration is a MANUAL step.

## Acceptance checklist
- [ ] Isolation check Q2 (a) and (b) pass in the user's database (MANUAL).
- [ ] Signed in as the Mumbai login, Feedback lists only Mumbai reviews and no other branch (MANUAL).
- [ ] The sidebar shows "My branch" for the branch login and not for a company-wide login (MANUAL).
- [ ] The branch login can change its branch name and place ID; the change shows on the Super Admin company page; NFC & QR opens (MANUAL).
- [ ] `update_my_branch` called by a company-wide login or a super admin fails with forbidden; slug and `is_active` are never changed (rls.sql).
