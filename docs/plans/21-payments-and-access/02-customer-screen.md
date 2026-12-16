# 21/02 — Customer screen for unpaid branches

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: 21/01 · Parallel with: 21/03, 21/04 (disjoint files)

## Decisions you need
B7 (screen) — run `grep -E '^\| B7 ' 00-README.md`. Contract from 21/01 (B5, B6): the form object has `accepting` (boolean; absent on old data = accepting); `submit_feedback` fails with `error.code === '55000'` when the branch is unpaid.

## Read first
- `web/src/customer/FeedbackPage.jsx` (whole file, ~85 lines): the `load` state (`loading | missing | error | ready`), the `missing` block markup, and `submit()` error handling.

## Scope (files you own)
- `web/src/customer/FeedbackPage.jsx`

## Tasks
1. **Screen.** After the `missing` and `error` branches and before the `sent` branch, add: `if (load.s === 'ready' && load.form.accepting === false) return <UnavailableScreen />` where the screen is the same `div.center > div` markup as the `missing` block with the B7 heading and paragraph. Define it as a tiny function in the same file; do not create a new file.
2. **Submit failure.** In `submit()`, when `e.code === '55000'`, set `load` to `{ s: 'unavailable' }` and render the same screen for `load.s === 'unavailable'` (also covers the case where `submit` happens after the plan expired). Keep every other error path as is.
3. **Nothing else.** `FeedbackFormView.jsx` is not touched: the rating UI is simply never rendered for an unpaid branch.

## Done when
- `cd web && npm run build` passes.
- Re-read the diff: a form without an `accepting` key or with `accepting: true` renders exactly as before; the "link isn't active" and "couldn't load" screens are unchanged.
- Browser checks stay MANUAL; list them in `## Result`. Append `## Result`.

## Result
- Changed `web/src/customer/FeedbackPage.jsx`: unavailable screen (B7 copy) for `load.s === 'unavailable'` or `form.accepting === false`; `submit()` sets `unavailable` on `e.code === '55000'`; other error paths unchanged.
- `cd web && npm run build` → PASS.
- MANUAL browser checks: (1) unpaid branch link shows the unavailable screen with no rating UI; (2) paid/old form renders as before; (3) submit on a branch that became unpaid switches to the unavailable screen; (4) inactive link and load-error screens unchanged.
