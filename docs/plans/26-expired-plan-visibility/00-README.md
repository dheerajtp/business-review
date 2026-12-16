# 26 — Show expired / ending plans in the app

Builds on: [`../21-payments-and-access/00-README.md`](../21-payments-and-access/00-README.md) · No `docs/PLAN.md` exists, so nothing to register.

## Goal
- **Super admin:** every company in the Companies list shows its plan status in a clear design, with the affected branches named.
- **Branch login (and company login):** the dashboard (`/business`, the Feedback home) shows a plan card at the top: valid until, ending soon, expired (feedback paused), or no plan recorded.
- No database change: `subscription_status()` (plan 21 B8) already returns per branch `state` (`inactive` | `due_soon` | `active`), `paid_through` (latest payment end date) and `days_left`, scoped by role.
- Out of scope (later): emails or push reminders, a status column in the branch list on the company page, removing the existing top banner (it stays), changing the 7-day "ending soon" window.

## Decisions (already made; do not revisit)
| # | Decision |
| --- | --- |
| O1 | **Status words.** From a branch row of `subscription_status()`: `paid_through` null and `state = 'inactive'` → **No plan**; `state = 'inactive'` with a `paid_through` → **Expired** (on `paid_through`); `state = 'due_soon'` → **Ending soon** (`days_left` days left, until `paid_through`); `state = 'active'` → **Active** (until `paid_through`). `paid_through` is an India-date (`Asia/Kolkata`) string; format with `formatDate` from `web/src/admin/PaymentList.jsx`. Known limit, unchanged from plan 21: a gap between two payments is not detected. |
| O2 | **Company roll-up (super admin).** New `web/src/lib/subscription.js`: `statusWord(row)` (O1) and `rollUp(rows)` returning, per `company_id`, `{ worst, counts: { none, expired, soon, active }, problem: [rows] }` where `worst` is the most severe word in the order Expired > No plan > Ending soon > Active, and `problem` lists the rows that are Expired, No plan or Ending soon sorted by that severity then branch name. A company with no active branch has no rows and shows no status. |
| O3 | **Companies list design.** `CompaniesPage.jsx` calls `supabase.rpc('subscription_status')` in its existing `Promise.all` (fail-soft: on error show no status, never break the page). Active (non-archived) company rows show, under the existing category line, a **status pill** by `worst` (`pill ok`/`pill warn`/`pill bad`/`pill off`-style classes: Active green, Ending soon amber, Expired red, No plan grey) with text such as `Expired · 2 of 3 branches`, and below it one muted line naming up to 3 problem branches (`Apple BKC — Mumbai: expired 12 Dec 2026`) plus `and N more`. No coloured side stripes or left borders anywhere (the design checker flags them). Archived rows show nothing. |
| O4 | **Plan card on the business dashboard.** New `web/src/shared/SubscriptionCard.jsx`, rendered at the top of `FeedbackListPage` only when the role is not super admin. It calls `subscription_status()` (rows are already scoped to the login: a branch login gets one row, a company login one per branch), fail-soft (render nothing on error or no rows). One compact card with a title "Your plan" and one line per branch: branch name (omitted when only one row), the O1 status pill, and the sentence: Active → `Valid until 31 Dec 2026`; Ending soon → `Ends 31 Dec 2026 (3 days left). Please renew to keep collecting feedback.`; Expired → `Expired on 12 Dec 2026. Feedback collection is paused. Please contact us to renew.`; No plan → `No plan recorded yet. Feedback collection is paused. Please contact us.` Expired and No plan rows are listed first. |
| O5 | **Shared look.** Add the small set of CSS rules for `.plan-card`, `.plan-line` and `.plan-note` to `web/src/styles.css`, using existing tokens (`--warn-soft`, `--warn-ink`, the existing `pill` variants; check `grep -n "\.pill" web/src/styles.css` for the variants that exist and add `ok`/`warn`/`bad` only if missing). Both screens reuse these classes. |

## Status
- [x] 01 — Web: subscription lib, Companies list status, business plan card (Sonnet) (web build passes; browser checks manual)

## Dependencies and parallel tracks
| Slice | Prerequisites | Parallel with | Model | Files touched |
| --- | --- | --- | --- | --- |
| 01 | none | none | Sonnet | `web/src/lib/subscription.js`, `web/src/shared/SubscriptionCard.jsx`, `web/src/admin/CompaniesPage.jsx`, `web/src/shared/FeedbackListPage.jsx`, `web/src/styles.css` |

**Rules for every slice:** no database or edge function changes; reuse `subscription_status()` as is.

## Acceptance checklist
- [ ] Super admin: every active company in `/admin/companies` shows a status pill; a company whose branches have no payments shows "No plan" (all of production today).
- [ ] After recording a payment that ended in the past for one branch, that company shows "Expired" and names the branch with its end date.
- [ ] A payment ending within 7 days shows "Ending soon" with the date; a payment ending later shows "Active".
- [ ] Branch login on `/business` sees the plan card with its own branch only; a company login sees one line per branch.
- [ ] The card text matches the status (Expired/No plan say feedback is paused); a super admin does not see the card on `/admin/feedback`.
- [ ] If `subscription_status` fails, both screens still load without a status.
