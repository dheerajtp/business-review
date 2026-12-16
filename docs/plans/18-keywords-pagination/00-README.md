# 18 — Paginate the admin keyword library

Master plan: none · Builds on: [`../17-create-keyword-in-picker/00-README.md`](../17-create-keyword-in-picker/00-README.md) (same area, different files)

## Goal
- `/admin/keywords` loads one page of keywords at a time instead of the whole library.
- Search and the category/archived filter keep working across the whole library, not just the visible page.

## Decisions (already made; do not revisit)
| # | Decision |
| --- | --- |
| Y1 | **Server-side paging.** In `web/src/admin/KeywordsPage.jsx` the keyword query uses `.range(from, to)` with `select(..., { count: 'exact' })`; page size is a constant `PAGE_SIZE = 10`. No DB, RLS or migration change; no new dependency. |
| Y2 | **Search and filter move to the server so they span all pages.** Search: `.ilike('label', `%${escaped}%`)` where `escaped` backslash-escapes `\`, `%` and `_` in the trimmed term; empty term adds no clause. Filter: `archived` → `.eq('is_active', false)`; `general` → `.eq('is_active', true).is('category_id', null)`; `<category id>` → `.eq('is_active', true).eq('category_id', id)`; `all` → no clause. The client-side `.filter()` calls are removed. |
| Y3 | **Same order as today, now in SQL.** `.order('is_active', { ascending: false }).order('sort_order').order('label')`. (The old client sort used `localeCompare` for label; SQL collation is acceptable.) |
| Y4 | **Search is debounced 300 ms** (local `useEffect` + `setTimeout`, no library). The input stays controlled by the immediate value; the query uses the debounced value. |
| Y5 | **Page state.** `page` is 0-based state. It resets to 0 whenever the debounced search or the filter changes. After Archive/Restore/save the current page reloads; if that page is now past the end (`page > 0` and the result is empty), step back one page. |
| Y6 | **Controls.** Below the list, shown only when `total > PAGE_SIZE`: "Previous" and "Next" `btn sm` buttons (disabled at the ends) and the text "Showing a–b of N". Always show "N keywords" count text in the bar area when `total > 0`. Reuse existing classes; add a small `kwl-pager` rule in `styles.css` only if needed. |
| Y7 | **`nextOrder` no longer derives from loaded rows.** A second `useAsync` fetches the highest `sort_order` (`.order('sort_order', { ascending: false }).limit(1)`) and `nextOrder = (max ?? 0) + 1`; it reloads together with the list. |
| Y8 | **Empty states keep today's wording**: "No keywords yet" only when `total === 0` with no search and filter `all`; otherwise "No matching keywords". Loading shows `ListSkeleton` only before the first data; later page changes keep the old rows visible (no flash). |
| Y9 | **Out of scope (later).** Paginating `/business/keywords`, the branch/company pickers, URL-synced page or search params, a page-size selector. |

## Status
- [x] 01 — Server-side pagination, search and filter on `/admin/keywords` (gated: web build passes; no verify script or lint exists in this repo)

## Dependencies and parallel tracks
| Slice | Prerequisites | Parallel with | Model | Files touched |
| --- | --- | --- | --- | --- |
| 01 | none (do not run at the same time as plan 17 if it needs `styles.css`) | none | Sonnet | `web/src/admin/KeywordsPage.jsx`, `web/src/styles.css` (small addition only if needed) |

**Rules for every slice:** read `CLAUDE.md` and `.ai/ENGINEERING_RULES.md` first; no DB or migration changes; no new dependency; no commits; `cd web && npm run build` must pass; append `## Result`.

## Acceptance checklist
- [ ] With more than 10 keywords the page shows 10 rows plus Previous/Next and "Showing a–b of N"; with 10 or fewer, no pager.
- [ ] Searching a term that only exists on page 2+ finds it; results page correctly and the page resets to the first.
- [ ] Search containing `%` or `_` matches literally.
- [ ] Each category filter, General and Archived return the right rows and totals, combined with a search.
- [ ] Archive, Restore, edit and New keyword refresh the list; archiving the last row of the last page steps back a page.
- [ ] New keyword still gets the next `sort_order` after the library's current maximum.
- [ ] Browser check is MANUAL until run.
