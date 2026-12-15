# 18/01 — Server-side pagination, search and filter on /admin/keywords

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: none · Parallel with: none (plan 17 must not run at the same time if it edits `styles.css`)

## Decisions you need
Y1–Y8 (all apply) — run `grep -E '^\| Y[1-8] ' 00-README.md`.

## Read first
- `web/src/admin/KeywordsPage.jsx` (whole file, 82 lines): current load-all query, client-side `shown` filter/sort, `nextOrder`, `editing`/`toggling` state, `KeywordForm` and `ConfirmDialog` wiring.
- `web/src/lib/useAsync.js`: `useAsync(fn, deps)` returns `{data, error, loading, reload}`; `deps` re-run it, and `data` is kept while reloading (`loading` flips true, `data` is not cleared).
- `web/src/lib/db.js`: `must(query)` returns only `data`, so it cannot give you `count`. For the paged query, await the query yourself and throw `new Error(error.message)` on `error`, returning `{ rows: data, total: count }`.
- `web/src/styles.css` lines ~616–620 (`kwl-` rules) for where a pager rule would go.

## Scope (files you own)
- `web/src/admin/KeywordsPage.jsx`
- `web/src/styles.css` (only a small `.kwl-pager` rule, only if needed)

## Tasks
1. **Constants and state.** `const PAGE_SIZE = 10;` Add `page` (0-based) and `debounced` search state. A `useEffect` on `search` sets `debounced` to `search.trim()` after 300 ms (clear the timer in cleanup). A second effect, or the change handlers, sets `page` to 0 when `debounced` or `filter` changes.
2. **Paged query.** Replace the `kws` `useAsync` with one keyed on `[debounced, filter, page]`. Build `supabase.from('keywords').select('id,label,category_id,is_active,sort_order,categories(name)', { count: 'exact' })`, then:
   - search (if `debounced`): `.ilike('label', `%${debounced.replace(/[\\%_]/g, '\\$&')}%`)`
   - filter: `archived` → `.eq('is_active', false)`; `general` → `.eq('is_active', true).is('category_id', null)`; `all` → nothing; otherwise `.eq('is_active', true).eq('category_id', filter)`
   - `.order('is_active', { ascending: false }).order('sort_order').order('label').range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)`
   - resolve to `{ rows: data, total: count }`; throw on error.
3. **Render from the server rows.** Delete the client `.filter()`/`.sort()` and iterate `kws.data.rows` directly. `total = kws.data?.total ?? 0`.
4. **Step back on empty page.** If `kws.data && kws.data.rows.length === 0 && page > 0`, call `setPage(p => p - 1)` (in an effect, not during render).
5. **`nextOrder`.** Add a `useAsync` fetching `must(supabase.from('keywords').select('sort_order').order('sort_order', { ascending: false }).limit(1))`; `nextOrder = (data?.[0]?.sort_order ?? 0) + 1`. Create keyword and archive/restore call a `reloadAll` that reloads both `kws` and this query (pass `reloadAll` to `KeywordForm onSaved` and use it after the toggle).
6. **Empty state.** `kws.data && rows.length === 0` shows `EmptyState`; title "No keywords yet" only when `total === 0 && !debounced && filter === 'all'`, else "No matching keywords" with the existing hints.
7. **Pager.** When `total > PAGE_SIZE`: below the list render a `div.kwl-pager` with a "Previous" `btn sm` (disabled when `page === 0`), the text `Showing ${from}–${to} of ${total}` (`from = page*PAGE_SIZE+1`, `to = min(total, from+PAGE_SIZE-1)`), and a "Next" `btn sm` (disabled when `to >= total`). When `total > 0 && total <= PAGE_SIZE`, show a small muted `N keywords` line instead. Add `.kwl-pager { display: flex; align-items: center; justify-content: space-between; gap: var(--s3); margin-top: var(--s4); }` only if existing classes do not suffice.
8. **Loading.** `ListSkeleton` only when `kws.loading && !kws.data`. Keep old rows while a later page loads; do not clear them.
9. **Leave unchanged:** `PageHead`, the search input and filter select markup (value stays bound to `search`, not `debounced`), `KeywordForm`/`ConfirmDialog` props apart from the reload and `nextOrder` changes, and the categories query.

## Done when
- `cd web && npm run build` passes (no test runner exists; do not add one). Run lint if `npm run lint` is defined.
- Re-read the final file against Y1–Y8; confirm no client-side filtering or sorting remains and no new imports beyond what is used.
- Check the `ilike` escaping with a one-line Node snippet: `'50%_a\\b'.replace(/[\\%_]/g, '\\$&')` must output `50\%\_a\\b`.
- Browser/acceptance checks stay MANUAL; state that in the Result. Append `## Result`.

## Result
Changed `web/src/admin/KeywordsPage.jsx` (server-side paged/search/filter query, debounce, step-back effect, `maxOrder` query + `reloadAll`, empty states, pager, count line) and `web/src/styles.css` (`.kwl-pager`).
- `npm run build` PASS; no `lint` script defined. Escape snippet outputs `50\%\_a\\b` PASS.
- Debounce effect resets page to 0 together with `debounced`; filter handler resets page too. Browser checks MANUAL (not run).
