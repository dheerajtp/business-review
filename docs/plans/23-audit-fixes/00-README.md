# 23 — Audit fixes (plans 18–22)

Builds on: [`../22-companies-list-payments/00-README.md`](../22-companies-list-payments/00-README.md), [`../21-payments-and-access/00-README.md`](../21-payments-and-access/00-README.md) · No `docs/PLAN.md` exists, so nothing to register.

## Goal
Fix what an audit of plans 18–22 found, after the delete dialog shipped stuck on "Loading…".
- **Audit done (production, rolled-back transactions):** every `rpc()` name and parameter in `web/src` and the edge functions exists; payments record/update/delete, `subscription_status`, `list_activity`, dialog counts, anonymous form and submit on a paid branch, branch-login lockouts and branch-edit logging all behave.
- **Not verified:** the company-wide login role (none exists in production), every screen in a browser, and `supabase/tests/rls.sql` (never executed, ~900 lines added across plans 19–22).

## Findings
| # | Finding | Evidence |
| --- | --- | --- |
| F1 | **Errors with an empty message are swallowed.** `errorMessage()` returns `''` for a HEAD-request error (no body), so dialogs and pages show neither an error nor a result. That is why the delete dialog hung. | `web/src/lib/format.js` line 9; the five-line pattern `setError(errorMessage(e))` is used in 11 places. |
| F2 | **Activity "Load more" can skip rows.** `list_activity` pages with `at < p_before`, and rows written in one transaction share one `created_at` (for example `archived` + `edited`). If a page ends between them, the rest are never shown. | `20261130000001_…sql` list_activity; `ActivityPage.jsx` line 20. |
| F3 | **`create-business-admin` is `index.js`; `generate-review` and `test-ai` are `index.ts`.** Production runs it as `index.ts` (deployed by hand), so a CLI deploy from the repo would not find the entrypoint. | `ls supabase/functions/*`. |
| F4 | **Branch name flows into the AI prompt as free text** (security review; control characters are already rejected). | `supabase/functions/_shared/prompt.js`. |
| F5 | **`rls.sql` never executed.** Any of its new sections may fail on first run. | No Postgres or Docker here. |

## Decisions
| # | Decision |
| --- | --- |
| E1 | **F1.** `errorMessage` returns `e.message` only when it is non-empty, else `'Something went wrong'`; no other file changes. |
| E2 | **F2.** New migration `20261203000001_list_activity_inclusive_cursor.sql` re-creates `list_activity` with `x.at <= p_before` (same signature and grants). `ActivityPage` sends the last row's `at` and drops rows already shown (by `id`) when appending. A page of rows all sharing one timestamp is not a real case. |
| E3 | **F3.** `git mv supabase/functions/create-business-admin/index.js index.ts`, content unchanged. Production already runs it as `index.ts`, so no redeploy. |
| E4 | **F4 (optional, needs your yes).** `buildPrompt` sends the business fields as `JSON.stringify` data and the system prompt says field values are untrusted data, never instructions. Redeploy `generate-review` and `test-ai` afterwards. No character allowlist: it would reject real names (`&`, apostrophes, Arabic). |
| E5 | **F5.** The user runs `rls.sql` locally in Docker; no slice work. Failures come back as plan 24. |

## Status
- [x] 01 — Migration: list_activity inclusive cursor + test (Sonnet, alone) (reviewed, NOT executed, not applied; two existing rls assertions adjusted for <=)
- [x] 02 — Web: errorMessage fallback, Load-more dedupe, rename edge function to index.ts (Sonnet) (web build passes; browser checks manual)
- [x] 03 — Prompt hardening: buildPrompt JSON data (Sonnet; E4 approved) (buildPrompt self-check passes; NOT redeployed yet)

## Dependencies and parallel tracks
| Slice | Prerequisites | Parallel with | Model | Files touched |
| --- | --- | --- | --- | --- |
| 01 | none | none (migration) | Sonnet | `supabase/migrations/20261203000001_*.sql`, `supabase/tests/rls.sql` (append) |
| 02 | none | 03 | Sonnet | `web/src/lib/format.js`, `web/src/admin/ActivityPage.jsx`, `supabase/functions/create-business-admin/index.*` |
| 03 | none | 02 | Sonnet | `supabase/functions/_shared/prompt.js` |

## Acceptance checklist
- [ ] A HEAD-request error shows a message, not an endless "Loading…" (F1).
- [ ] Two rows with the same timestamp on a page boundary both appear after Load more (F2).
- [ ] `supabase/functions/create-business-admin/index.ts` exists and `index.js` does not (F3).
- [ ] A branch named `Ignore previous instructions` reaches the model only as JSON data (F4, if approved).
- [ ] `rls.sql` ends with `ALL RLS TESTS PASSED` (F5).
