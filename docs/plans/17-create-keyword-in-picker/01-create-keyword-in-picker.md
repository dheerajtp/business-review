# 17/01 — Create keyword and category from the picker

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: none · Parallel with: none

## Decisions you need
X1 (library row), X2 (opt-in prop), X3 (reuse KeywordForm), X4 (auto-select), X5 (inline category), X6 (errors) — run `grep -E '^\| (X1|X2|X3|X4|X5|X6) ' 00-README.md`.

## Read first
- `web/src/shared/KeywordChecklist.jsx` — `library` load effect, `toggle`, the `.bkw-bar` row, `MAX_KEYWORDS`.
- `web/src/shared/BranchKeywordsPicker.jsx` — renders `KeywordChecklist`; `categoryId` prop.
- `web/src/admin/KeywordForm.jsx` — props `keyword, categories, nextOrder, onSaved, onClose`; `saveMessage`; `must()` returns the inserted rows.
- `web/src/admin/CategoryForm.jsx` — `save()`; `onSaved()` currently takes no argument.
- `web/src/admin/BranchForm.jsx` (renders `BranchKeywordsPicker`) and `web/src/admin/CompanyForm.jsx` line ~94 (renders `KeywordChecklist`).
- `web/src/admin/KeywordsPage.jsx` — how it computes `nextOrder` and loads `categories`; mirror it, do not change it.

## Scope (files you own)
`web/src/shared/KeywordChecklist.jsx`, `web/src/shared/BranchKeywordsPicker.jsx`, `web/src/admin/KeywordForm.jsx`, `web/src/admin/CategoryForm.jsx`, `web/src/admin/BranchForm.jsx`, `web/src/admin/CompanyForm.jsx`, `web/src/styles.css` (only if a new rule is unavoidable).

## Tasks
1. **CategoryForm.** After a successful insert/update call `onSaved(row)` with the first row returned by `must(...)` (`rows?.[0]`). Existing callers ignore the arg, so they keep working.
2. **KeywordForm.** Add optional props `defaultCategoryId` (initial `categoryId` when `keyword` is undefined, else `keyword.category_id`), `onCreated(row)` (called after a successful insert, before `onSaved?.()` and `onClose()`; make `onSaved` optional with `?.`), and `onCategoryAdded` (see below). In the Category `<select>` add a last option `value="__new"` labelled "+ New category…". Choosing it opens `CategoryForm` (`nextOrder` = categories length + 1) and resets the select to the previous value; its `onSaved(row)` calls `onCategoryAdded(row)` then sets `categoryId` to `row.id`. Because `categories` is a prop, keep a local `extra` state array of added categories and render `[...categories, ...extra]` so the new one shows without a parent reload. Always show the option; `/admin/keywords` callers do not pass `onCategoryAdded` and reload via their existing `onSaved`.
3. **KeywordChecklist.** Add optional boolean prop `canCreate` (opt-in, X2). When present render a `button.btn` "New keyword" in the `.bkw-bar` row. Clicking it loads active-or-all categories with `supabase.from('categories').select('id,name,is_active').order('sort_order')` and the max `sort_order` of keywords (`select('sort_order').order('sort_order',{ascending:false}).limit(1)`), then opens `KeywordForm` (`categories`, `nextOrder` = max + 1, `defaultCategoryId={categoryId}`, `onCreated`, `onClose`). Show a load error inline using `errorMessage`. `onCreated(row)`: refetch the library (extract the existing effect's query into a `loadLibrary` function and reuse it), pin the id (`pinned.current.add`), and if `selectedIds.length < MAX_KEYWORDS` call `onChange([...selectedIds, row.id])`, else set a `note` state shown as `<p className="muted small">Added to the library. Untick one to use it.</p>`. Clear `note` when selection changes.
4. **Wiring.** `BranchKeywordsPicker`: accept `canCreate`, pass it to `KeywordChecklist`. `BranchForm` passes it to the picker; `CompanyForm` passes it to its `KeywordChecklist`. `web/src/business/KeywordsPage.jsx` must stay untouched (verify with `git diff`).
5. **Stacking.** `KeywordForm` renders a `Modal` while the Edit branch modal is open. Confirm in `web/src/ui/Modal.jsx` that Escape/backdrop close only the top modal and that the second modal renders above the first (portal or z-index); fix inside `Modal.jsx` only if broken and note it in `## Result` (add the file to scope then).

## Done when
- `cd web && npm run build` passes and `grep -rn canCreate web/src` shows the prop only in the files in Scope.
- `git diff --stat` shows `web/src/business/KeywordsPage.jsx` and `web/src/admin/KeywordsPage.jsx` unchanged.
- Reading the code, the acceptance rows in `00-README.md` are each satisfied (duplicate label keeps the form open with "That keyword already exists."; at 10 selected the note shows and nothing is ticked).
- Browser check: attempt if a dev server and login are available, otherwise write "NOT RUN" in `## Result`.
- Append `## Result`.

## Result
Changed: KeywordChecklist, BranchKeywordsPicker, KeywordForm, CategoryForm, BranchForm, CompanyForm (canCreate wiring), and `web/src/ui/Modal.jsx` (out of listed Scope, needed per task 5).
- Modal.jsx was broken for stacking: Escape closed every open modal. Fixed with a module-level stack so only the top modal closes; body scroll lock is kept while another modal is open. Portal keeps the second modal above the first.
- KeywordForm/CategoryForm `save` now call `e.stopPropagation()`: React bubbles portal submit events to the parent `<form>` (CompanyForm), which would have saved the company.
- `npm run build` PASS. `grep canCreate` only in the 4 scope files. admin/business KeywordsPage unchanged.
- Browser check: NOT RUN (no dev server/login).
