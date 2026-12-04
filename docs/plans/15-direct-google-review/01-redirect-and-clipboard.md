# 15/01 — Redirect to Google, copy to clipboard, remove ThankYou

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: none · Parallel with: none

## Decisions you need
V1–V6 — run `grep -E '^\| V[1-6] ' 00-README.md`.

## Read first
- `web/src/customer/FeedbackPage.jsx` (whole file, 61 lines: `submit`, the `submissionId` branch)
- `web/src/customer/ThankYou.jsx` (what is being deleted; `copy` and `openGoogle` are the logic to port)
- `web/src/customer/FeedbackFormView.jsx` (the submit button area and `submitting` prop)
- `web/src/lib/format.js` `googleReviewUrl`
- `grep -rn "thanks\|\.choices\|\.choice\b" web/src --include=*.css` for dead styles

## Scope (files you own)
`web/src/customer/FeedbackPage.jsx`, `web/src/customer/FeedbackFormView.jsx` (hint only), `web/src/customer/ThankYou.jsx` (delete), CSS files under `web/src` (remove only rules unused after deletion).

## Tasks
1. **Submit flow.** In `submit()`: before the RPC, if `draft.rating >= 4` and `draft.comment.trim()` is non-empty, `try { await navigator.clipboard.writeText(...) } catch {}` — start the call synchronously in the click turn; do not let failure block. Then the existing RPC. On success: if `draft.rating >= 4 && load.form.google_place_id`, `void supabase.rpc('mark_google_click', { p_id: data })` then `window.location.assign(googleReviewUrl(load.form.google_place_id))`; otherwise `setSent(true)`. Keep the existing error handling.
2. **Sent block.** Replace the `submissionId` state and the `<ThankYou>` branch with a `sent` state rendering the inline block described in V5 (same markup style as the `missing` branch).
3. **Hint.** In `FeedbackFormView`, when `submitting` and rating >= 4 and comment non-empty, show a small muted line near the submit button: "Your comment is copied. Paste it on Google." (use `role="status"`).
4. **Delete** `ThankYou.jsx`, its import, and any CSS rules left unused; `grep -r ThankYou web/src` must be empty. Remove now-unused imports.

## Done when
`cd web && npm run build` passes and `grep -r ThankYou web/src` is empty. Browser and phone clipboard checks NOT RUN unless actually run. Append `## Result`.

## Result
Changed FeedbackPage.jsx (clipboard, redirect, `sent` block), FeedbackFormView.jsx (hint), deleted ThankYou.jsx, removed .thanks/.choices/.choice CSS in styles.css. `npm run build` PASS; `grep -r ThankYou web/src` empty. Browser/phone clipboard checks NOT RUN.
