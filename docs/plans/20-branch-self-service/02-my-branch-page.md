# 20/02 — "My branch" page, route and sidebar link

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: 20/01 · Parallel with: none

## Decisions you need
Q4 (page), Q5 (sidebar) — run `grep -E '^\| Q[45] ' 00-README.md`. The RPC from 20/01: `supabase.rpc('update_my_branch', { p_name, p_google_place_id })`, errors `forbidden`, `invalid name`, `invalid place id`.

## Read first
- `web/src/admin/BranchForm.jsx`: the Field labels, hint text, `maxLength`, error and busy handling to copy.
- `web/src/admin/BranchQr.jsx` lines 1–12: props `branch` (needs `id, company_id, name, slug`) and `onClose`.
- `web/src/business/KeywordsPage.jsx` lines 1–40: the loading/error pattern (`useAsync`, `ListSkeleton`, `ErrorState`, `PageHead`).
- `web/src/App.jsx` lines ~40–46 (business routes and the lazy imports near line 17) and `web/src/layout/Sidebar.jsx` (BUSINESS groups, `useAuth`).
- `web/src/lib/format.js`: `errorMessage`.

## Scope (files you own)
- `web/src/business/BranchPage.jsx` (new), `web/src/App.jsx`, `web/src/layout/Sidebar.jsx`

## Tasks
1. **BranchPage.** `useAsync` loading `must(supabase.from('branches').select('id,company_id,name,slug,google_place_id,is_active').limit(1))` and taking `[0]`; none found → `EmptyState` "No branch is linked to this login". `PageHead title="My branch" subtitle="Update how your branch appears and get its NFC tag and QR code."`. A form (reuse the `stack`, `Field`, `input`, `btn primary` classes as in `BranchForm`): "Branch name" (`required maxLength={120}`) and "Google Place ID" (`required maxLength={300}`, class `input mono`, same hint text). Save calls the RPC, shows `errorMessage(err)` in `p.alert` on failure and `p.alert.ok` "Saved." on success, then `reload()`. An "NFC & QR" `btn` opens `<BranchQr branch={branch} onClose={...} />`. If `!branch.is_active` show a muted note "This branch is archived" and no form.
2. **Route.** Add a lazy import and `<Route path="/business/branch" element={<BranchPage />} />` inside the existing `RequireRole role="business_admin"` group, beside `/business/keywords`. A company-wide login that opens the URL just sees the empty state (RLS may return several branches: use the first only if exactly one row is returned; otherwise show the empty state).
3. **Sidebar.** In `Sidebar`, when `auth.profile?.branch_id` is set, add `['/business/branch', 'My branch', 'companies', false]` to the business "Set up" links (build the group from the profile; do not mutate the module-level constant). Company-wide and super admin sidebars unchanged.

## Done when
- `cd web && npm run build` passes.
- Re-read the diff: nothing renders differently for `branch_id: null` logins or super admins.
- Browser checks stay MANUAL; list them in `## Result`. Append `## Result`.

## Result
Files: web/src/business/BranchPage.jsx (new), web/src/App.jsx (lazy import + `/business/branch` route), web/src/layout/Sidebar.jsx (My branch link only when `profile.branch_id`; BUSINESS constant not mutated).
Page loads with `.limit(2)` and shows the editor only when exactly one row returns, otherwise the empty state. Archived branch shows "This branch is archived" with no form or QR.
Checks: `cd web && npm run build` (see status in report).
MANUAL browser checks: branch login sees "My branch" link; save name/place ID shows "Saved."; RPC errors show in the alert; NFC & QR modal opens; company-wide login has no link and sees the empty state at the URL; super admin sidebar unchanged.
