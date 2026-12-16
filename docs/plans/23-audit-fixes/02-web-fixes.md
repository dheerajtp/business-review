# 23/02 — Web fixes: errorMessage fallback, Load-more dedupe, edge function file name

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: none (works with or without 23/01 applied) · Parallel with: 23/03 (disjoint files)

## Decisions you need
E1, E2 (client half), E3 — run `grep -E '^\| E(1|2|3) ' 00-README.md`.

## Read first
- `web/src/lib/format.js` lines 9–10 (`errorMessage`).
- `web/src/admin/ActivityPage.jsx` (whole file, ~60 lines): `fetchRows`, the first-load effect, the Load more handler, the `done` flag.
- `supabase/functions/create-business-admin/` (one file).

## Scope (files you own)
- `web/src/lib/format.js`, `web/src/admin/ActivityPage.jsx`, `supabase/functions/create-business-admin/index.js` → `index.ts`

## Tasks
1. **E1.** Change `errorMessage` so an object with a `message` that is empty or not a string falls through to `'Something went wrong'`: `typeof e === 'object' && e && e.message ? String(e.message) : 'Something went wrong'`, keeping the `Error` branch (also falling back when its message is empty). Do not touch callers.
2. **E2 client.** In `ActivityPage.jsx` Load more: build `const seen = new Set(rows.map((r) => r.id))`, append only `next.filter((r) => !seen.has(r.id))`. Keep the cursor as the last returned row's `at`. The `done` flag must be based on the raw `next.length < PAGE` (before filtering), so a page that is all duplicates does not end paging early.
3. **E3.** `git mv supabase/functions/create-business-admin/index.js supabase/functions/create-business-admin/index.ts`. Content unchanged. Grep the repo (`docs`, `supabase`, `web`, `package.json`, README files) for `create-business-admin/index.js` and update any reference.

## Done when
- `cd web && npm run build` passes.
- `git diff --stat` shows only the files in Scope (a rename counts as one). Browser checks are MANUAL; list them in `## Result`. Append `## Result`.

## Result
Changed: `web/src/lib/format.js` (errorMessage falls back on empty/non-string message; Error instances covered by the object branch), `web/src/admin/ActivityPage.jsx` (Load more dedupes by id; `done` still uses raw page length), `supabase/functions/create-business-admin/index.js` -> `index.ts` (git mv, content unchanged).
Checks: `cd web && npm run build` PASS. Remaining `index.js` mentions are only in historical plan docs (19, 06, 22), left as-is.
Manual browser checks: Activity page Load more shows no duplicate rows; an error with empty message shows "Something went wrong".
