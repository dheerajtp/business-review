# 21/04 — Reminder banner for all roles

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: 21/01 · Parallel with: 21/02, 21/03 (disjoint files)

## Decisions you need
B8 (status RPC and its fields), B9 (banner) — run `grep -E '^\| B[89] ' 00-README.md`. The RPC is `supabase.rpc('subscription_status')` with no arguments; rows are `{ branch_id, branch_name, company_id, company_name, paid_through, days_left, state }`, `state` is `'active' | 'due_soon' | 'inactive'`, dates are `YYYY-MM-DD` strings, and the caller's role already limits the rows.

## Read first
- `web/src/layout/AppShell.jsx` (whole file): the `.content` block with `<TopBar/>` and `<main className="main"><Outlet /></main>`.
- `web/src/auth/AuthContext.jsx` (`useAuth`) for `auth.profile.role` and `auth.status`.
- `web/src/lib/useAsync.js` and an existing `p.alert` usage in `web/src/admin/LoginList.jsx` for the alert classes.
- `web/src/styles.css`: grep `\.alert` to see which alert variants (e.g. `ok`) exist before deciding on styling.

## Scope (files you own)
- `web/src/layout/SubscriptionBanner.jsx` (new), `web/src/layout/AppShell.jsx`, `web/src/styles.css` (only a small `.sub-banner` rule, only if the existing classes cannot do it)

## Tasks
1. **Component.** `SubscriptionBanner` loads `subscription_status` once on mount with `supabase.rpc` (not `useAsync` if you need a custom catch; any error or empty result renders nothing). Group rows into `inactive` and `due_soon`.
2. **Business and branch logins (`profile.role === 'business_admin'`).** For `inactive` rows render a danger message per B9 listing the branch names (join with ", "); when every inactive row has a `paid_through` use "Subscription ended on {date}." with the latest date, else "No subscription is recorded." For `due_soon` rows render a warning "Your subscription for {names} ends on {earliest date} ({N} days left)." using the smallest `days_left` (singular "1 day left"). Never show amounts (there are none).
3. **Super admin.** One summary line "{x} subscription(s) ending within 7 days, {y} inactive." and up to 5 rows: `inactive` first, then `due_soon` by soonest end, each as a `Link` (react-router) to `/admin/companies/{company_id}` reading `{company_name} — {branch_name}: ends {date}` or `inactive`. Add "and {n} more" when truncated.
4. **Dismiss.** A "Dismiss" `btn sm` hides it; remember the dismissal in `sessionStorage` under `sub-banner:` + the rendered text, guarded with try/catch like `AppShell` does for localStorage. A changed message shows again.
5. **Mount.** In `AppShell.jsx` render `<SubscriptionBanner />` inside `.content` between `<TopBar/>` and `<main>`; only when `useAuth().status === 'signed_in'` is already guaranteed by the route guards, so no extra check is needed. Show nothing when all rows are `active` (no empty box, no layout shift).
6. **Styling.** Prefer existing `alert` classes (danger and, if one exists, warning) with `role="status"`. If no warning variant exists, add `.sub-banner` rules (a calm amber background using existing CSS variables) and keep them under ~10 lines. Do not touch other CSS.

## Done when
- `cd web && npm run build` passes.
- Re-read the diff: `AppShell` still renders sidebar, top bar, outlet and the new-feedback provider as before, and the banner renders nothing for `active` rows or on an RPC error (migration 21/01 may not be applied yet, so the error path matters).
- Browser checks stay MANUAL; list them in `## Result`. Append `## Result`.

## Result
Files: web/src/layout/SubscriptionBanner.jsx (new), web/src/layout/AppShell.jsx (mount between TopBar and main), web/src/styles.css (4 `.sub-banner` rules appended; no warning alert variant existed, uses --warn-soft/--warn-ink).
Checks: `cd web && npm run build` PASS.
Behaviour: RPC error/non-array/all-active renders null. Danger style if any inactive row, else amber. Dismiss key = all line texts joined, in sessionStorage.
Manual browser checks (not run): business login with inactive/due_soon rows; super admin summary + links + "and n more"; dismiss persists across navigation, reappears on changed text; no banner when migration 21/01 is unapplied.
