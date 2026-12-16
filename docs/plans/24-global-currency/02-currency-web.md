# 24/02 — Web: currency lib, Settings page, payment form and displays

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: none (works before the migration is applied, falling back to KWD/KD) · Parallel with: none (single web slice)

## Decisions you need
J5 (Settings page), J6 (money display), J3 (the client sends `p_currency: null`) — run `grep -E '^\| J(3|5|6) ' 00-README.md`.

## Read first
- `web/src/admin/PaymentForm.jsx` (whole file, ~70 lines): the `CURRENCIES` constant (line 7), `currency` state, the amount and currency fields (~44–49), the rpc payload (~31).
- `web/src/admin/PaymentList.jsx`: exports `formatMoney` (line 6) and its use (line 33); other exports (`todayIST`, `formatDate`, `METHOD_LABELS`) stay.
- `web/src/admin/ActivityList.jsx`: `import { formatMoney }` (line 2), `FIELDS`, the money use at line 15, and the `describe(row)` switch structure.
- `web/src/admin/ActivityPage.jsx` line 10 (`TYPES`).
- `web/src/admin/AiSettingsPage.jsx` (first ~60 lines only) as the pattern for a settings page with a save button; `web/src/ui/{PageHead,Field}.jsx`.
- `web/src/App.jsx` (lazy imports and the admin route group), `web/src/layout/Sidebar.jsx` (the `SUPER` constant), `web/src/layout/NavIcon.jsx` (the `PATHS` map).

## Scope (files you own)
- `web/src/lib/currency.js` (new), `web/src/admin/SettingsPage.jsx` (new), `web/src/admin/PaymentForm.jsx`, `web/src/admin/PaymentList.jsx`, `web/src/admin/ActivityList.jsx`, `web/src/admin/ActivityPage.jsx`, `web/src/App.jsx`, `web/src/layout/Sidebar.jsx`, `web/src/layout/NavIcon.jsx`

## Tasks
1. **`lib/currency.js` (J6).** Export `useCurrency()` returning `{ code, symbol, format, reload }`. It loads once on mount with `supabase.from('app_settings').select('currency_code,currency_symbol').maybeSingle()`, state starts at `{ code: 'KWD', symbol: 'KD' }` and stays there on any error or empty result. `format(amount, currency)`: when `currency` is undefined/null or equals the global code, return `` `${symbol} ${n}` `` where `n = new Intl.NumberFormat('en', { minimumFractionDigits: d, maximumFractionDigits: d }).format(amount)` and `d = new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits` (3 for KWD; wrap in try/catch, default 2); for any other code return `new Intl.NumberFormat('en', { style: 'currency', currency }).format(amount)` (try/catch → `` `${currency} ${amount}` ``).
2. **Payment form (J6).** In `PaymentForm.jsx` remove `CURRENCIES`, the `currency` state and the currency field; call `useCurrency()`; render the amount input inside the existing field with the symbol shown before it (a small `<span className="muted">{symbol}</span>` beside the input is enough), `step="0.001"`, `min="0.001"`; send `p_currency: null`. Editing a payment keeps showing the global symbol for the amount unless the payment's stored currency differs, in which case show that code instead of the symbol.
3. **Displays.** `PaymentList.jsx`: delete the exported `formatMoney`; the list component calls `useCurrency()` and renders `cur.format(p.amount, p.currency)`. `ActivityList.jsx`: replace the `formatMoney` import with `useCurrency()` inside the component (the `describe` helper receives `format` as a parameter) and use `format(snap.amount, snap.currency)`. Remove every other use of `formatMoney` (grep).
4. **Activity wording (J6).** In `ActivityList.jsx` `describe`, handle `entity === 'setting'`: `Changed currency` plus the changes from `row.details.changes`: `` `${code} ${from} → ${to}` `` for `currency_code` and the same for `currency_symbol`, joined with `, `. In `ActivityPage.jsx` add `['setting', 'Settings']` to `TYPES`.
5. **Settings page (J5).** `SettingsPage.jsx`: `PageHead title="Settings" subtitle="App-wide options."`; a section "Payment currency" with two `Field`s ("Currency code", maxLength 3, value upper-cased on change; "Symbol", maxLength 6), prefilled from `useCurrency()` (re-seed state when it finishes loading), a Save button disabled while busy or when the code is not exactly 3 letters or the symbol is empty, calling `supabase.rpc('set_currency', { p_code, p_symbol })`, then `reload()` and a short "Saved" note; errors through `errorMessage` shown as an `alert`; the help text from J5. Route in `App.jsx` (`/admin/settings`, lazy, inside the super-admin group beside `/admin/activity`), sidebar entry `['/admin/settings', 'Settings', 'settings', false]` after "AI review" in the SUPER "Set up" group, and a `settings` gear icon in `NavIcon.jsx` (a circle plus a simple 8-tooth path; keep it a single `PATHS` entry like the others).

## Done when
- `cd web && npm run build` passes and `grep -rn "formatMoney\|CURRENCIES" web/src` finds nothing.
- Re-read the diff: no currency select remains, `p_currency` is `null` in both rpc calls (record and update), the pages still render when `app_settings` or `set_currency` is missing (fallback KWD/KD).
- Browser checks stay MANUAL; list them in `## Result`. Append `## Result`.

## Result
Changed: web/src/lib/currency.js (new), web/src/admin/SettingsPage.jsx (new), PaymentForm.jsx, PaymentList.jsx, ActivityList.jsx, ActivityPage.jsx, App.jsx, layout/Sidebar.jsx, layout/NavIcon.jsx.
Checks: `cd web && npm run build` PASS; `grep -rn "formatMoney\|CURRENCIES" web/src` empty.
Activity `setting` rows read `details.changes.{currency_code,currency_symbol}.{from,to}` (matches the migration).
Manual (browser, not run): Settings page save/prefill; payment form shows symbol, no currency select; old-currency payment edit shows its code; payment list and activity amounts; fallback KD when app_settings is missing.
