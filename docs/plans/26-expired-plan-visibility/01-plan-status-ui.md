# 26/01 — Web: subscription lib, Companies list status, business plan card

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: none · Parallel with: none

## Decisions you need
O1 (status words), O2 (roll-up), O3 (Companies list), O4 (plan card), O5 (CSS) — run `grep -E '^\| O[1-5] ' 00-README.md`.

## Read first
- `web/src/layout/SubscriptionBanner.jsx` (whole file): how `subscription_status` rows are fetched fail-soft and which fields they have (`branch_id, branch_name, company_id, company_name, paid_through, days_left, state`).
- `web/src/admin/CompaniesPage.jsx` (whole file, ~75 lines): the `Promise.all` load, the row markup (`div.item` > `div.title`, `div.muted.small` category line, `div.actions`).
- `web/src/shared/FeedbackListPage.jsx`: the `isSuper` line near the top and the `return (` block that starts with `<PageHead …>` (~line 100).
- `web/src/admin/PaymentList.jsx` line 6 (`formatDate`, exported).
- `web/src/styles.css`: the `.pill` rules (lines ~128–132) and `.sub-banner` rules (grep `sub-banner`) as the pattern for tokens.

## Scope (files you own)
- `web/src/lib/subscription.js` (new), `web/src/shared/SubscriptionCard.jsx` (new), `web/src/admin/CompaniesPage.jsx`, `web/src/shared/FeedbackListPage.jsx`, `web/src/styles.css`

## Tasks
1. **`lib/subscription.js` (O1, O2).** Export `statusWord(row)` returning `'Expired' | 'No plan' | 'Ending soon' | 'Active'` (O1 rules) and `rollUp(rows)` returning a `Map` or object keyed by `company_id` with `{ worst, counts: { none, expired, soon, active }, problem }` (O2; severity order Expired > No plan > Ending soon > Active; `problem` sorted by severity then `branch_name`). Also export `pillClass(word)`: Expired `'pill bad'`, No plan `'pill off'`, Ending soon `'pill warn'`, Active `'pill ok'`.
2. **Companies list (O3).** In `CompaniesPage.jsx` add `supabase.rpc('subscription_status')` to the existing `Promise.all`, wrapped so an error becomes an empty list (`.then(({ data, error }) => (error ? [] : data ?? []))`, no throw). Compute `rollUp` once per render and, for each active (`c.is_active`) company that has an entry, render under the category line: `<span className={pillClass(worst)}>{worst} · {n} of {total} branches</span>` (`n` = branches that are not Active; for Active show `All {total} branches`), then one `div.muted.small.plan-note` per problem branch up to 3: `{branch_name}: expired 12 Dec 2026` / `ending 31 Dec 2026` / `no plan recorded`, then `and {k} more` when there are more. Archived rows and companies without an entry show nothing.
3. **Plan card (O4).** `SubscriptionCard.jsx`: fetches `subscription_status` once on mount (fail-soft: return `null` on error or no rows), sorts Expired and No plan first, and renders `section.plan-card` with an `h2` "Your plan" and one `div.plan-line` per row: branch name only when there is more than one row, the status pill, and the sentence from O4 (exact wording in the decision). Use `formatDate` for dates. In `FeedbackListPage.jsx` render `{!isSuper && <SubscriptionCard />}` directly above `<StatsStrip …>`.
4. **CSS (O5).** Add `.pill.ok` (green: use the existing success token if one exists, else `background: #e3f4e8; color: #1f6b3a`), `.plan-card` (card surface, padding, radius like other cards; no border-left or side stripe), `.plan-line` (flex, gap, wrap, aligned items), `.plan-note` (margin-top small). Do not touch existing rules.

## Done when
- `cd web && npm run build` passes.
- Re-read the diff: no colored side border anywhere, both screens render when the RPC errors (no throw), a super admin never gets the card, archived companies show no status.
- Browser checks stay MANUAL; list them in `## Result` (today every branch is "No plan"; to see Expired record a payment with past dates, to see Ending soon one that ends within 7 days). Append `## Result`.

## Result
Added web/src/lib/subscription.js, web/src/shared/SubscriptionCard.jsx; edited CompaniesPage.jsx, FeedbackListPage.jsx, styles.css (.pill.ok, .plan-card/.plan-line/.plan-note; no side borders). `cd web && npm run build` PASS.
Manual browser checks (not run): Companies list shows pills/notes (all branches "No plan" today); record past-dated payment for Expired, one ending within 7 days for Ending soon; business login shows "Your plan" card, super admin does not; archived companies show no status; RPC failure hides both.
Follow-up: SubscriptionCard.jsx Ending soon sentence now says `1 day left` for days_left 1 and `N days left` otherwise (0 → `0 days left`); `cd web && npm run build` PASS.
