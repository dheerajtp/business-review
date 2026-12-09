# 16 — Make the review text reliably reach Google's form

Master plan: none · Builds on and amends: [`../15-direct-google-review/00-README.md`](../15-direct-google-review/00-README.md) (V1, V2, V3)

## Goal
- A customer who wants to post on Google ends up with their review text in Google's box with one paste, every time.
- Honest limit: Google's review form is cross-origin and has no prefill parameter or API for customers, so no code on our site can type into it.

## Decisions (already made; do not revisit)
| # | Decision |
| --- | --- |
| W1 | **Why plan 15 failed.** The clipboard write ran before the RPC and redirect, so it can be dropped (page unloads before it settles, iOS permission, or the Google page opens in the Maps app and the user never pastes). A silent copy followed by an instant redirect gives the customer no cue to paste. |
| W2 | **Last-step screen replaces the instant redirect (amends V1).** For rating 4 or 5 with a comment, after a successful `submit_feedback` show one compact screen, not the old ThankYou: the comment in a read-only box, and ONE primary button "Copy and open Google". Rating 4 or 5 without a comment, or a missing `google_place_id`, behave as in plan 15 (redirect, or the V5/V6 `sent` block). |
| W3 | **Copy happens inside the button tap.** The button `onClick` calls `navigator.clipboard.writeText(comment)` synchronously (first statement, no await before it), then `mark_google_click`, then opens `googleReviewUrl(place_id)` with `window.open(url, '_blank', 'noopener')`; if that returns null, `window.location.assign(url)`. If `writeText` rejects, fall back to selecting the comment text (`textarea.select()` + `document.execCommand('copy')`) and still open Google. |
| W4 | **Visible instructions.** Above the button: "Tap the button, then long-press the review box on Google and choose Paste." Below, a secondary text button "Copy again" that stays on the screen (the customer can return from Google and recopy). After the tap, the button text becomes "Copied. Open Google again". |
| W5 | **Remove the plan 15 pre-RPC clipboard write and the submitting hint** in `FeedbackPage.jsx` and `FeedbackFormView.jsx`; the form's Submit now only submits. |
| W6 | **Under 4 stars** unchanged from plan 15 V5. Still no Google. |
| W7 | **Out of scope (later).** Browser extension, Google Business Profile API (it only manages the owner's replies, not customer posting), QR deep links into the Maps app. |

## Status
- [ ] 01 — Last-step screen with tap-to-copy-and-open

## Dependencies and parallel tracks
| Slice | Prerequisites | Parallel with | Model | Files touched |
| --- | --- | --- | --- | --- |
| 01 | none | none | Sonnet | `web/src/customer/FeedbackPage.jsx`, `web/src/customer/FeedbackFormView.jsx`, `web/src/customer/GoogleStep.jsx` (new), `web/src/styles.css` (small additions) |

**Rules for every slice:** read `CLAUDE.md` and `.ai/ENGINEERING_RULES.md` first; no DB or RPC changes; no commits; `cd web && npm run build` must pass; append `## Result`.

## Acceptance checklist
- [ ] 4 or 5 stars with a comment shows the last-step screen with the comment and the paste instructions; no automatic redirect.
- [ ] Tapping "Copy and open Google" puts the comment on the clipboard and opens the Google review page; long-press Paste in Google's box inserts it (check on iOS Safari and Android Chrome).
- [ ] Blocked clipboard still opens Google and the comment stays selectable on screen.
- [ ] Under 4 stars and missing place id behave as in plan 15.
- [ ] Browser and phone checks are MANUAL until run.
