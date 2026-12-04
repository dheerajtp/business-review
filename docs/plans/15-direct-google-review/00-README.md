# 15 — Go straight to the Google review page after submit

Master plan: none · Builds on: customer feedback flow (`web/src/customer/`) · Amends: removes the ThankYou screen

## Goal
- After a customer submits feedback, the browser goes straight to the Google review page for the branch. No intermediate thank-you page.
- The review text is on the clipboard by default, so the customer only has to paste it.

## Decisions (already made; do not revisit)
| # | Decision |
| --- | --- |
| V1 | **Redirect.** In `FeedbackPage.submit`, on RPC success, call `supabase.rpc('mark_google_click', { p_id: data })` (fire and forget, errors ignored), then `window.location.assign(googleReviewUrl(form.google_place_id))` in the same tab. No new tab (popup blockers) and no intermediate screen. |
| V2 | **Clipboard by default.** At the start of `submit()` (inside the Submit click, so the user gesture is valid) call `navigator.clipboard.writeText(draft.comment.trim())` when the comment is non-empty; errors are swallowed and never block submit. Copy happens before the RPC, not after, because Safari rejects clipboard writes after an `await`. |
| V3 | **No auto-fill.** The Google review form is cross-origin and cannot be pre-filled by URL or script. "Input the content inside it" is delivered as the clipboard copy (V2) plus a one-line hint on the form's Submit button area: "Your comment is copied. Paste it on Google." shown while submitting. |
| V4 | **Remove ThankYou.** Delete `web/src/customer/ThankYou.jsx` and its import and branch in `FeedbackPage.jsx`; delete the `.thanks`, `.choices`, `.choice` CSS if used nowhere else. `submissionId` state is replaced by `sent`. |
| V5 | **Rating split.** Rating 4 or 5 redirects (V1). Rating under 4 does not go to Google: show the same inline block style as the `missing` state in `FeedbackPage` (h1 "Thank you", muted line "Your feedback for {branch_name} was sent privately to the team."), driven by a `sent` boolean. This is not a ThankYou page: no component, no Google button. The V2 clipboard copy applies only when rating is 4 or 5. |
| V6 | **Missing place id.** If `form.google_place_id` is empty, use the `sent` block from V5 instead of redirecting (no dead Google URL). |
| V7 | **Out of scope (later).** Browser extension or bookmarklet auto-paste, QR deep links, rating-based routing (low ratings kept private). |

## Status
- [x] 01 — Redirect, clipboard copy and ThankYou removal (build PASS, no ThankYou refs; browser and phone checks NOT RUN)

## Dependencies and parallel tracks
| Slice | Prerequisites | Parallel with | Model | Files touched |
| --- | --- | --- | --- | --- |
| 01 | none | none | Sonnet | `web/src/customer/FeedbackPage.jsx`, `web/src/customer/FeedbackFormView.jsx` (hint only), `web/src/customer/ThankYou.jsx` (delete), `web/src/**/*.css` (dead rules only) |

**Rules for every slice:** read `CLAUDE.md` and `.ai/ENGINEERING_RULES.md` first; no DB or RPC changes (`mark_google_click` and `submit_feedback` exist); no commits; `cd web && npm run build` must pass; append `## Result`.

## Acceptance checklist
- [ ] Submitting 4 or 5 stars navigates to `search.google.com/local/writereview?placeid=…` with no thank-you screen.
- [ ] Under 4 stars shows the inline private-sent message and no Google redirect.
- [ ] The clipboard holds the customer's comment after submit (empty comment: clipboard untouched).
- [ ] A blocked clipboard does not stop submit or redirect.
- [ ] `grep -r ThankYou web/src` finds nothing; build passes.
- [ ] Browser check NOT RUN until manually verified on a phone (iOS Safari and Android Chrome).
