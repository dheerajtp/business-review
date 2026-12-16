# 22/04 — Activity UI: list component, page, route, sidebar, company page swap

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: 22/01 · Parallel with: 22/02, 22/03 (disjoint files)

## Decisions you need
D9 (RPC shape), D10 (list wording), D11 (page, route, sidebar, icon) — run `grep -E '^\| D(9|10|11) ' 00-README.md`. RPC: `supabase.rpc('list_activity', { p_entity, p_company_id, p_limit, p_before })` returns rows `{ id, at, entity, entity_id, action, actor_email, company_id, company_name, entity_name, details }`; entity is `payment | company | branch | login`; action is `created | edited | archived | restored | deleted`. Payment rows' `details` is `{ before, after }` snapshots (`{amount, currency, start_date, end_date, method, reference, note, branch_ids}` or null); company and branch rows' `details` is `{name}` (created, archived, restored), `{changes: {field: {from, to}}}` (edited), `{name, branches, counts: {branches, logins, feedback, payments}}` (company deleted); login rows' `details` is `{email, branch_id, branch_name}`.

## Read first
- `web/src/admin/PaymentActivity.jsx` (whole file): the existing per-row wording and the changed-field comparison to reuse.
- `web/src/admin/PaymentList.jsx`: exports `formatMoney`, `formatDate`, `todayIST`, `METHOD_LABELS`.
- `web/src/admin/CompanyDetailPage.jsx`: the `Promise.all` activity query, the "Payment activity" section, the imports.
- `web/src/App.jsx` lines ~28–45 (admin route group and lazy imports), `web/src/layout/Sidebar.jsx` (the SUPER constant), `web/src/layout/NavIcon.jsx` (the `PATHS` map).
- `web/src/admin/KeywordsPage.jsx` (the `kwl-bar` filter bar and list markup) as the visual pattern for a filter bar.
- `web/src/lib/format.js`: `formatDateTime`, `errorMessage`.

## Scope (files you own)
- `web/src/admin/ActivityList.jsx` (new), `web/src/admin/ActivityPage.jsx` (new), `web/src/admin/PaymentActivity.jsx` (delete), `web/src/admin/CompanyDetailPage.jsx`, `web/src/App.jsx`, `web/src/layout/Sidebar.jsx`, `web/src/layout/NavIcon.jsx`

## Tasks
1. **ActivityList.jsx (D10).** Props `rows`, `error`, `showCompany` (bool). Empty state "No activity yet."; error "Couldn't load activity: …". One list item per row using existing `list`/`item`/`muted small` classes: formatted time, `row.actor_email ?? 'System'`, and a sentence built by a function `describe(row)` covering every entity/action combination in the contract above (payments: Recorded/Edited (list changed fields: compare `before` and `after`, treating `branch_ids` as a set)/Deleted with `formatMoney(amount, currency)`; companies and branches: Created, Edited (name the changed fields), Archived, Restored, Deleted — company delete adds the counts, for example "(2 branches, 1 login, 6 feedback, 1 payment)" with correct singular/plural; logins: "Created login {email} ({branch_name ?? 'whole company'})"). With `showCompany`, append the company name (muted) when present. Unknown combinations fall back to `{action} {entity}` so nothing crashes on future events.
2. **Company page swap.** In `CompanyDetailPage.jsx` replace the `payment_activity` query with `must(supabase.rpc('list_activity', { p_company_id: id, p_limit: 50 })).then((rows) => ({ rows }), (e) => ({ error: e.message }))`, rename the section heading to "Activity", render `<ActivityList rows={activity.rows} error={activity.error} />`, remove the `PaymentActivity` import, and delete `PaymentActivity.jsx`. Nothing else on that page changes.
3. **ActivityPage.jsx (D11).** `PageHead title="Activity" subtitle="Everything done in the admin: payments, companies, branches and logins."`. A type filter `select.select` (All, Payments, Companies, Branches, Logins → `p_entity` null, `payment`, `company`, `branch`, `login`). State: rows, loading, error, `done` flag. First load and every filter change reset and fetch 50 rows (`p_limit: 50`); a "Load more" `btn` appends the next 50 using `p_before` = the last row's `at`, and hides when a fetch returns fewer than 50. Use `ListSkeleton` for the first load and `ActivityList showCompany` for the rows.
4. **Route, sidebar, icon.** In `App.jsx` add `const ActivityPage = lazy(() => import('./admin/ActivityPage'));` and `<Route path="/admin/activity" element={<ActivityPage />} />` inside the existing super-admin group beside `/admin/companies`. In `Sidebar.jsx` add `['/admin/activity', 'Activity', 'activity', false]` to the SUPER "Manage" group, after Companies. In `NavIcon.jsx` add `activity: ['M12 7v5l3 2', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z']` to `PATHS`.

## Done when
- `cd web && npm run build` passes and no file imports the deleted `PaymentActivity`.
- Re-read the diff: the detail page still loads when `list_activity` fails (fallback), and the business/branch sidebars are unchanged.
- Browser checks stay MANUAL (the RPC may not be applied yet); list them in `## Result`. Append `## Result`.

## Result
Changed: new web/src/admin/ActivityList.jsx and ActivityPage.jsx; CompanyDetailPage.jsx (list_activity RPC with soft-fail, "Activity" heading); App.jsx (lazy route /admin/activity); Sidebar.jsx (SUPER Manage); NavIcon.jsx (activity icon); deleted PaymentActivity.jsx. Names come from row.entity_name (fallback details.name).
Checks: `cd web && npm run build` PASS; grep PaymentActivity in web/src empty.
Manual (RPC may not be applied): /admin/activity loads, filter changes, Load more appends and hides at <50; company page shows Activity or an inline error if RPC missing.
