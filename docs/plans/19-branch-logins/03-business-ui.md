# 19/03 — Business-side UI for branch logins

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: 19/01 · Parallel with: 19/02 (disjoint files)

## Decisions you need
Z10 (branch login UI) — run `grep -E '^\| Z10 ' 00-README.md`. Z3/Z4 explain why: after plan 19/01 a branch login's queries already return only its own branch, and `set_company_keywords` is forbidden for it.

## Read first
- `web/src/auth/AuthProvider.jsx` lines ~20–25 (the `profiles` select) and the `useMemo` value.
- `web/src/business/KeywordsPage.jsx` (whole file, ~90 lines): the `companies`/`branches` load, the Company keywords card, the branch list.
- `web/src/shared/FeedbackListPage.jsx` lines ~15–60 (meta load, `isSuper`) and ~105–125 (the company and branch selects).
- `web/src/layout/ProfileMenu.jsx` line ~12 (role label).

## Scope (files you own)
- `web/src/auth/AuthProvider.jsx`, `web/src/business/KeywordsPage.jsx`, `web/src/shared/FeedbackListPage.jsx`, `web/src/layout/ProfileMenu.jsx`

## Tasks
1. **Profile.** Change the select to `'role, company_id, branch_id'` so `auth.profile.branch_id` exists (null for company-wide logins).
2. **Business KeywordsPage.** `const branchOnly = Boolean(useAuth().profile?.branch_id);` (import `useAuth` from `../auth/useAuth`, same as other files do). When `branchOnly`: do not render the "Company keywords" card, and show the subtitle "Choose up to 10 keywords customers can pick for your branch." instead of the company wording; the "Branch override" heading and per-branch cards stay (RLS returns only that branch). Keep the note under the picker: "Leave empty to use the company's keywords." Company-wide logins render exactly as today.
3. **FeedbackListPage.** In the filter bar, do not render the branch `select` when the visible branch list (`visibleBranches`) has 1 or fewer entries and the user is not super admin. Super admin and multi-branch logins are unchanged.
4. **ProfileMenu.** Role label: super admin → "Super admin"; else `profile.branch_id` → "Branch admin"; else "Business admin".
5. Do not touch the `/business` route structure or Sidebar.

## Done when
- `cd web && npm run build` passes.
- A profile with `branch_id: null` renders every file's output identically to before (re-read your diff to confirm each change is gated on `branch_id`).
- Browser checks are MANUAL; say so. Append `## Result`.

## Result
Changed AuthProvider (select branch_id), business/KeywordsPage (branchOnly hides company card, branch subtitle), FeedbackListPage (branch select hidden when non-super and <=1 visible branch), ProfileMenu (Branch admin label). `cd web && npm run build` PASS. Browser checks MANUAL, not run. All changes gated on branch_id / single branch. useAuth imported from ../auth/AuthContext (as other files do).
