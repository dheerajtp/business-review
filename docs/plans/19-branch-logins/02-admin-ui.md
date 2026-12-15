# 19/02 — Edge function and admin UI: branch picker, scope pills, new-branch prompt

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: 19/01 · Parallel with: 19/03 (disjoint files)

## Decisions you need
Z6 (edge function), Z7 (form), Z8 (list), Z9 (new-branch prompt) — run `grep -E '^\| Z[6-9] ' 00-README.md`. Z5 gives the new `list_business_admins` columns: `branch_id`, `branch_name`.

## Read first
- `supabase/functions/create-business-admin/index.js` (whole file): validation block and the `profiles` insert.
- `web/src/admin/AdminLoginForm.jsx`, `web/src/admin/LoginList.jsx` (whole files).
- `web/src/admin/BranchForm.jsx` lines 8–28 (`save`, `onSaved`).
- `web/src/admin/CompanyDetailPage.jsx`: the `login`/`editing` state, the `BranchForm` and `AdminLoginForm` render lines, `onCreated={reload}`.

## Scope (files you own)
- `supabase/functions/create-business-admin/index.js`
- `web/src/admin/AdminLoginForm.jsx`, `web/src/admin/LoginList.jsx`, `web/src/admin/BranchForm.jsx`, `web/src/admin/CompanyDetailPage.jsx`

## Tasks
1. **Function (Z6).** Read optional `branch_id` from the body. If present and not a UUID (`UUID` regex) → 400 `Valid branch required`. Look it up with `admin.from('branches').select('id,company_id').eq('id', branch_id).maybeSingle()`; not found → 404 `Branch not found`; `company_id` mismatch → 400 `Branch does not belong to this company`. Do this before creating the auth user. Insert `branch_id` (or `null`) into `profiles`. Everything else, including the rollback, stays.
2. **AdminLoginForm (Z7).** New optional props `branches = []`, `initialBranchId = ''`. State `branchId` initialised from `initialBranchId`. When `branches.length > 0` render `Field label="Can see"` with a `select.select`: `<option value="">Whole company</option>` then each branch by name. Send `branch_id: branchId || undefined` in the invoke body. Helper line: "This person will see only {scope}'s feedback." where scope is the branch name or the company name. Success message names the scope. Add an optional prop `intro` (string) rendered above the form as `<p className="muted small">`, used by task 4.
3. **LoginList (Z8).** Under the email block show a pill: `<span className="pill">{l.branch_name ?? 'Whole company'}</span>` (reuse the existing `pill` class; no new CSS). Change the empty hint to the Z8 copy.
4. **BranchForm + CompanyDetailPage (Z9).** `BranchForm`: for a NEW branch use the insert result (`must(...select())` returns an array; take `[0]`) and call `onSaved(row)`; for an edit call `onSaved()` as before. `CompanyDetailPage`: keep `onSaved={reload}` behaviour but also, when called with a row, `setLogin({ branchId: row.id, branchName: row.name })`. Generalise `login` to `false | { branchId?, branchName? }`: the header button and `LoginList onAdd` open `{}`. Render `AdminLoginForm` with `branches={branches.filter((b) => b.is_active)}`, `initialBranchId={login.branchId ?? ''}` and, when `login.branchName`, `intro={`Create a login for ${login.branchName}? You can skip this.`}`; the form's existing Cancel button serves as Skip (relabel it "Skip" only when `intro` is set). Because `reload` replaces `branches`, make sure the new branch is in the list passed to the form (use the reloaded data; open the prompt after `reload()` resolves, or pass the new row in explicitly).
5. **Do not change** the plan 17 picker files or anything outside Scope.

## Done when
- `cd web && npm run build` passes.
- Read the final function once: an invalid or foreign `branch_id` never reaches `createUser`; a missing `branch_id` behaves exactly as before.
- Edit-branch path still just saves and closes with no login prompt.
- Deploy and browser checks are MANUAL; say so. Append `## Result`, noting the user must redeploy `create-business-admin`.

## Result
Changed: create-business-admin/index.js (optional branch_id validated before createUser, written to profiles), AdminLoginForm (Can see select, intro, Skip), LoginList (scope pill, new empty copy), BranchForm (onSaved(row) for new only), CompanyDetailPage (login state is false | {branchId, branchName, branch}; new row passed explicitly into the form's branches).
`cd web && npm run build` PASS. Deploy and browser checks are MANUAL; the user must redeploy `create-business-admin`.
