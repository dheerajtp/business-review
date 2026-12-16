# 24 — Global payment currency (default KWD, symbol KD)

Builds on: [`../21-payments-and-access/00-README.md`](../21-payments-and-access/00-README.md), [`../22-companies-list-payments/00-README.md`](../22-companies-list-payments/00-README.md) · No `docs/PLAN.md` exists, so nothing to register.

## Goal
- **Super admin** sets one currency (code + short symbol) for the whole app in a new Settings page; default **KWD / KD**.
- **Record payment** no longer asks for a currency: it only asks for the amount, shown with the symbol (for example `KD 12.500`).
- Out of scope (later): per-company currency, conversion between currencies, a currency list or picker, symbol placement options, changing the currency of existing payments.

## Decisions (already made; do not revisit)
| # | Decision |
| --- | --- |
| J1 | **Setting table.** `public.app_settings` singleton: `id boolean primary key default true check (id)`, `currency_code text not null default 'KWD' check (currency_code ~ '^[A-Z]{3}$')`, `currency_symbol text not null default 'KD' check (char_length(currency_symbol) between 1 and 6 and currency_symbol !~ '[[:cntrl:]]')`, `updated_at timestamptz not null default now()`. One seed row. RLS on; `revoke all from anon, authenticated; grant select to authenticated`; select policy super admin only (`current_app_role() = 'super_admin'`). No insert/update/delete grant. |
| J2 | **`set_currency(p_code text, p_symbol text) returns void`.** `security definer set search_path = public`; `forbidden` 42501 unless super admin. Trim both; code upper-cased; invalid code or symbol (shape of J1) → `invalid currency` / `invalid symbol`, 22023. Updates the singleton, and when the values changed writes one `activity_log` row (J4). No change = no log row. `revoke all from public, anon; grant execute to authenticated`. |
| J3 | **Payments use the global currency.** `payments.currency` stays as a per-row snapshot (history). Its check changes to `currency ~ '^[A-Z]{3}$'` and its default to `'KWD'`. `record_payment` keeps its signature but **ignores `p_currency`** and inserts the current `app_settings.currency_code`. `update_payment` keeps its signature, **ignores `p_currency`** and keeps the row's stored currency (an old AED payment stays AED). Both drop the old `invalid currency` check; everything else in both functions is unchanged. The client sends `p_currency: null`. |
| J4 | **Three decimals and the audit trail.** `payments.amount` becomes `numeric(12,3)` (widening, non-destructive; KWD has fils) and both functions `round(p_amount, 3)`. `activity_log.entity` check also allows `'setting'`. `set_currency` logs `entity 'setting'`, `action 'edited'`, `entity_name 'Currency'`, `company_id`/`company_name` null, `details {"changes": {"currency_code": {"from","to"}, "currency_symbol": {"from","to"}}}` with only the changed fields, and `actor_id`/`actor_email` as in the company trigger. `list_activity` needs no change (it passes `entity` through). |
| J5 | **Settings page.** New super-admin route `/admin/settings` (`web/src/admin/SettingsPage.jsx`, lazy), sidebar "Settings" in the SUPER "Set up" group after "AI review", new `settings` gear icon in `NavIcon.jsx`. It reads `app_settings` (`select currency_code,currency_symbol`) and saves through `set_currency`; fields "Currency code" (3 letters, auto upper-case) and "Symbol" (1–6 characters); help text: "Applies to new payments. Payments already recorded keep their currency." Errors through `errorMessage`. |
| J6 | **Money display.** New `web/src/lib/currency.js`: `useCurrency()` loads `app_settings` once per page (fail-soft: on error it falls back to `{ code: 'KWD', symbol: 'KD' }`) and returns `{ code, symbol, format(amount, currency) }`. `format` renders `"<symbol> <amount>"` when `currency` is the global code, with the fraction digits Intl reports for that code (3 for KWD), and falls back to `Intl.NumberFormat('en', {style:'currency', currency})` for any other stored code (old payments). `PaymentList` and `ActivityList` use it instead of the current `formatMoney`; `PaymentForm` drops the currency select and shows the symbol as a prefix label, `step="0.001"`, `min="0.001"`, and sends `p_currency: null`. `ActivityList` also describes `setting` rows ("Changed currency: KWD → AED, KD → د.إ") and `ActivityPage` adds a "Settings" filter value. |
| J7 | **Rollout.** Apply the migration (rolled-back transaction first), then the web change is live on deploy. No edge function change. Production has no payments yet, so nothing is converted. |

## Status
- [x] 01 — Migration: app_settings, set_currency, record/update_payment, 3 decimals, activity entity + rls.sql (Sonnet, alone) (rls.sql NOT executed; migration dry-run passed on production in a rolled-back transaction; NOT applied)
- [x] 02 — Web: currency lib, Settings page, payment form and displays, activity wording (Sonnet) (web build passes; browser checks manual)

## Dependencies and parallel tracks
| Slice | Prerequisites | Parallel with | Model | Files touched |
| --- | --- | --- | --- | --- |
| 01 | none | none (migration) | Sonnet | `supabase/migrations/20261204000001_global_currency.sql`, `supabase/tests/rls.sql` (existing currency assertions updated, new ones appended) |
| 02 | none (RPC and table are only needed at run time) | none needed | Sonnet | `web/src/lib/currency.js`, `web/src/admin/{SettingsPage,PaymentForm,PaymentList,ActivityList,ActivityPage}.jsx`, `web/src/App.jsx`, `web/src/layout/{Sidebar,NavIcon}.jsx` |

**Rules for every slice:** no edge function changes; never edit an applied migration (new file only); `rls.sql` is not executed here (the user runs it in Docker), so say NOT executed.

## Acceptance checklist
- [ ] A fresh database has one `app_settings` row: `KWD` / `KD`.
- [ ] A company or branch login cannot read `app_settings` or call `set_currency` (42501); invalid code or symbol is rejected (22023).
- [ ] Changing the currency logs one `setting` activity row; saving unchanged values logs none.
- [ ] `record_payment` stores the global currency whatever `p_currency` is; `update_payment` keeps the stored currency; amounts keep 3 decimals.
- [ ] The Record/Edit payment form has no currency select and shows `KD` before the amount.
- [ ] Payment lists and the Activity page show `KD 12.500` style amounts for the global currency and the old format for any other stored currency.
- [ ] Super admin can change code and symbol on `/admin/settings`, and the next payment form shows the new symbol.
