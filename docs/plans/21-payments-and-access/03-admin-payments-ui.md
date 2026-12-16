# 21/03 — Admin: payment form (record and edit), list, activity log, branch cover pills

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: 21/01 · Parallel with: 21/02, 21/04 (disjoint files)

## Decisions you need
B3 (RPC signatures and errors), B10 (form), B11 (list, activity, pills) — run `grep -E '^\| B(3|10|11) ' 00-README.md`. RPC names: `record_payment`, `update_payment`, `delete_payment`; parameter names are `p_company_id, p_amount, p_currency, p_start, p_end, p_method, p_reference, p_note, p_branch_ids` (update has `p_id` instead of `p_company_id`).

## Read first
- `web/src/admin/CompanyDetailPage.jsx` (whole file): the `Promise.all` data load with the logins fallback, header buttons, branch rows, and how `AdminLoginForm` and `ConfirmDialog` are rendered.
- `web/src/admin/AdminLoginForm.jsx` (whole file): the modal form pattern (`Modal`, `Field`, error and busy state, `errorMessage`).
- `web/src/admin/LoginList.jsx`: list and pill markup to imitate.
- `web/src/ui/ConfirmDialog.jsx` (props: `title`, `message`, `confirmLabel`, `onClose`, `onConfirm` async) and `web/src/lib/format.js` (`formatDateTime`, `errorMessage`).

## Scope (files you own)
- `web/src/admin/PaymentForm.jsx` (new), `web/src/admin/PaymentList.jsx` (new), `web/src/admin/PaymentActivity.jsx` (new), `web/src/admin/CompanyDetailPage.jsx`

## Tasks
1. **PaymentForm.jsx.** As B10. Controlled state for every field; `branchIds` as a `Set`/array initialised from `payment.payment_branches` on edit or all active branches on create; a "Select all" checkbox; Save disabled while `busy`; block Save with an inline message "Choose at least one branch." when none is selected. Submit calls `supabase.rpc(payment ? 'update_payment' : 'record_payment', {...})` (add `p_id` for update, `p_company_id` for create), sends `p_amount` as a number, empty reference/note as `null`, then `onSaved()` and `onClose()`. Show `errorMessage(err)` on failure.
2. **PaymentList.jsx.** Props: `payments`, `branches`, `error`, `onEdit(payment)`, `onDelete(payment)`, `onAdd`. Row and empty state exactly as B11. Compute the status pill with `todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })` (YYYY-MM-DD, compare as strings with `start_date`/`end_date`). Show date-only strings readably (e.g. `new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })`; write this helper once in `PaymentList.jsx` and export it for `PaymentActivity.jsx`). Show the method with a readable label map (`bank_transfer` → "Bank transfer", etc.). An `error` prop shows `p.alert` "Couldn't load payments: …".
3. **PaymentActivity.jsx.** Props: `rows`, `error`. Render per B11: formatted time (`formatDateTime`), actor email (or "Unknown"), verb, amount with currency; for `updated`, list the field names whose before/after values differ (compare the snapshots field by field; treat `branch_ids` as a set). Empty state "No payment activity yet."
4. **CompanyDetailPage.jsx.** Extend the `Promise.all` with two fallback-wrapped queries (a failure must not break the page, same pattern as the logins): `payments` (select as in B11, `.eq('company_id', id)`, newest `start_date` first) and `payment_activity` (`select('id,payment_id,action,actor_email,details,created_at').eq('company_id', id).order('created_at', { ascending: false }).limit(50)`). Add a "Record payment" button to the header `div.row` (between "Add business login" and "New branch"). Add state for the payment form (`false | { payment? }`) and for the payment being deleted; Delete uses `ConfirmDialog` and `supabase.rpc('delete_payment', { p_id })`, then reload. Render, after the Business logins section: `<h2>Payments</h2><PaymentList …/>` then `<h2>Payment activity</h2><PaymentActivity …/>`. `PaymentForm` gets `company`, `branches={branches.filter((b) => b.is_active)}`, and reloads on save.
5. **Branch cover pills (B11).** In the branch row title, after the Archived pill, for an `is_active` branch with no payment whose range includes `todayIST` and that includes the branch id, render `<span className="pill off">No active payment</span>`. When the payments query failed, render no cover pills.
6. **Nothing else.** No CSS file changes; reuse `pill`, `alert`, `item`, `list`, `btn sm`, `muted`, `small`, `mono`. Do not touch plan 19/20 behaviour (logins list, branch form, NFC & QR, archive).

## Done when
- `cd web && npm run build` passes.
- Re-read the diff: the page still loads when `payments` or `payment_activity` fails (fallback, as for logins); all earlier buttons and sections are unchanged.
- Browser checks stay MANUAL (migration 21/01 may not be applied); list them in `## Result`. Append `## Result`.

## Result
Added PaymentForm/PaymentList/PaymentActivity.jsx; extended CompanyDetailPage.jsx (fallback-wrapped payments + payment_activity queries, Record payment button, Payments and Payment activity sections, delete via ConfirmDialog + delete_payment, "No active payment" branch pills, hidden if payments query failed). `cd web && npm run build` PASS.
PaymentList.jsx exports todayIST, formatDate, formatMoney, METHOD_LABELS.
Manual (migration not applied): record/edit/delete payment, branch select-all, empty-branch error, status pills, activity changed-fields, page still loads with queries failing.
