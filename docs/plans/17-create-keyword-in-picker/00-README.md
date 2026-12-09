# 17 — Create a keyword from the Edit branch picker

Master plan: none · Builds on: keyword library (`web/src/admin/KeywordForm.jsx`, `web/src/admin/KeywordsPage.jsx`), pickers (`web/src/shared/KeywordChecklist.jsx`, `web/src/shared/BranchKeywordsPicker.jsx`) · Amends: none

## Goal
- A superadmin editing a branch (Branch override keywords) can create a missing keyword without leaving the modal.
- The new keyword goes into the main (global) `keywords` library, so every company and branch can use it, and it is ticked in the picker straight away.
- If no existing category fits, the superadmin can also create a category from the same flow.

## Decisions (already made; do not revisit)
| # | Decision |
| --- | --- |
| X1 | **Library, not branch-local.** A new keyword is a normal row in `public.keywords` (`label` 1–60 chars, unique on `lower(label)`, `is_active` true, `sort_order` = max existing + 1, `category_id` chosen or null = General). No new table, column, RPC or migration. Writes use the same direct `supabase.from('keywords').insert` that `KeywordForm` uses; existing RLS already limits writes to super admins. |
| X2 | **Superadmin only, opt-in.** `KeywordChecklist` gets an optional boolean prop `canCreate` (default false). Only when true does the checklist show a "New keyword" button in its search bar row. `BranchForm` (admin screens only) passes `canCreate` through `BranchKeywordsPicker`; `CompanyForm` passes it too (same checklist, same admin role). `web/src/business/KeywordsPage.jsx` never passes it, so business users never see the button. |
| X3 | **Reuse KeywordForm.** Open the existing `KeywordForm` modal (stacked over the Edit branch modal) with `keyword` undefined. Add optional prop `onCreated(row)` to `KeywordForm`, called with the inserted row (`.select()` already returns it) before `onSaved`/`onClose`. The category dropdown defaults to the branch's `categoryId` when given (new optional prop `defaultCategoryId`), else General. |
| X4 | **Auto-select.** On `onCreated`, the checklist reloads its library, adds the new id to `selectedIds` if fewer than `MAX_KEYWORDS` (10) are selected, and pins it so it shows. If already at 10 it is created but not ticked, and a short inline note says "Added to the library. Untick one to use it." Selection is not saved until the existing "Save keywords" button is pressed. |
| X5 | **Inline new category (the "sub-category" case).** In `KeywordForm`, next to the Category select, add a "+ New category" option that opens the existing `CategoryForm` and, on save, reloads the category list and selects the new category. Needs `CategoryForm` `onSaved(row)` to return the inserted row (optional arg; existing callers unaffected). `KeywordForm` currently receives `categories` from its parent: the picker flow loads them itself (`supabase.from('categories').select('id,name,is_active').order('sort_order')`). Real `subcategories` (company-level business types under a category) are NOT created here. |
| X6 | **Errors.** Duplicate label shows the existing message "That keyword already exists." (`KeywordForm.saveMessage`), and the modal stays open. Category duplicate uses `taxonomyError`. |
| X7 | **Out of scope (later).** Branch-only private keywords, creating real subcategories in this flow, editing or archiving keywords from the picker, bulk add. |

## Status
- [x] 01 — Create keyword and category from the picker (build PASS; browser check NOT RUN)

## Dependencies and parallel tracks
| Slice | Prerequisites | Parallel with | Model | Files touched |
| --- | --- | --- | --- | --- |
| 01 | none | none | Sonnet | `web/src/shared/KeywordChecklist.jsx`, `web/src/shared/BranchKeywordsPicker.jsx`, `web/src/admin/KeywordForm.jsx`, `web/src/admin/CategoryForm.jsx`, `web/src/admin/BranchForm.jsx`, `web/src/admin/CompanyForm.jsx`, `web/src/styles.css` (only if needed) |

**Rules for every slice:** read `CLAUDE.md` and `.ai/ENGINEERING_RULES.md` first; no DB or migration changes; no new dependency; existing `/admin/keywords` page behaviour unchanged; no commits; `cd web && npm run build` must pass; append `## Result`.

## Acceptance checklist
- [ ] As superadmin, Edit branch shows a "New keyword" button beside the keyword search.
- [ ] Creating "foo bar" adds it to `/admin/keywords` (global) and it appears ticked in the picker.
- [ ] With 10 already ticked, the keyword is created, not ticked, and the note shows.
- [ ] Duplicate label shows "That keyword already exists." and nothing is inserted.
- [ ] In the new-keyword form, "+ New category" creates a category and selects it; the keyword saves under it.
- [ ] The business-user keywords page shows no "New keyword" button.
- [ ] `cd web && npm run build` passes. Browser check NOT RUN until manually verified.
