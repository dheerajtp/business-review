# 22/03 — Companies list: name link, Record payment, Delete dialog

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: 22/01 · Parallel with: 22/02, 22/04 (disjoint files)

## Decisions you need
D1 (name link), D2 (Record payment), D3 (delete dialog) — run `grep -E '^\| D[1-3] ' 00-README.md`. RPC contract from 22/01 (D4): `supabase.rpc('delete_company', { p_company_id, p_confirm_name })`; errors `forbidden`, `company must be archived`, `name does not match`.

## Read first
- `web/src/admin/CompaniesPage.jsx` (whole file, ~70 lines): the `Promise.all` load, the row markup with `.actions`, `editing` and `toggling` state, the `ConfirmDialog` usage.
- `web/src/admin/PaymentForm.jsx` lines 1–20 (props: `company`, `branches`, `payment` optional, `onSaved`, `onClose`).
- `web/src/ui/Modal.jsx`, `web/src/ui/ConfirmDialog.jsx` (how a danger confirm is built), `web/src/ui/Field.jsx`, `web/src/lib/format.js` (`errorMessage`).
- `web/src/styles.css`: grep `\.btn\.danger\|\.btn\.sm` to find an existing danger button style before adding anything.

## Scope (files you own)
- `web/src/admin/CompaniesPage.jsx`, `web/src/admin/DeleteCompanyDialog.jsx` (new), `web/src/styles.css` (one small rule at most, only if no danger button style exists)

## Tasks
1. **Name link (D1).** Replace `{c.name}` inside `div.title` with `<Link to={`/admin/companies/${c.id}`}>{c.name}</Link>`; keep the Archived pill. If the link renders blue and clashes, add `.item .title a { color: inherit; }`.
2. **Record payment (D2).** Add the `branches` query to the `Promise.all` and to the returned object. Add state `paying` (company or null). For `c.is_active` rows render `<button className="btn sm" disabled={!hasBranch} title={hasBranch ? undefined : 'Add a branch first'} onClick={() => setPaying(c)}>Record payment</button>` between the Link button and Edit, where `hasBranch` is whether the company has an active branch. Render `{paying && data && <PaymentForm company={paying} branches={data.branches.filter((b) => b.company_id === paying.id && b.is_active)} onSaved={reload} onClose={() => setPaying(null)} />}`.
3. **Delete (D3).** For `!c.is_active` rows render a "Delete" `btn sm` (danger style if one exists) after Restore, setting state `deleting`. Create `DeleteCompanyDialog.jsx` (props `company`, `onDeleted`, `onClose`): on mount load counts with five head-only count queries via `Promise.all` (`branches`, `feedback_submissions`, `payments`, `profiles`; `{ count: 'exact', head: true }`, `.eq('company_id', company.id)`; the profiles count is "logins"); show a loading line until they return, an error line if they fail (then still allow nothing destructive until counts loaded). Text: "This permanently deletes {name}: {b} branches, {l} logins, {f} feedback entries, {p} payments. This cannot be undone." Input "Type the company name to confirm" (`autoComplete="off"`); the delete button is disabled until `value.trim() === company.name` and counts are loaded and not busy. Submit calls the RPC, shows `errorMessage(err)` on failure, else `onDeleted()` then `onClose()`. In `CompaniesPage`, `onDeleted={reload}`.
4. **Unchanged:** the existing Archive/Restore `ConfirmDialog`, Edit, New company, empty states.

## Done when
- `cd web && npm run build` passes.
- Re-read the diff: archived rows keep Restore and gain Delete; active rows keep Archive and gain Record payment; no row has both Delete and Archive.
- Browser checks stay MANUAL (the RPC may not be applied yet); list them in `## Result`. Append `## Result`.

## Result
Changed: web/src/admin/CompaniesPage.jsx (name Link, branches query, Record payment, Delete, dialogs), new web/src/admin/DeleteCompanyDialog.jsx. styles.css untouched (`.btn.danger` exists; link colour not added).
Checks: `cd web && npm run build` PASS.
Manual (RPC not applied): name link navigates; Record payment disabled without active branch; archived row shows Restore+Delete only; Delete needs exact name and loaded counts; check `.item .title a` colour (add `color: inherit` if it clashes).
