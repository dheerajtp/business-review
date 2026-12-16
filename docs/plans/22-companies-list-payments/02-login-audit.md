# 22/02 — Edge function logs login creation

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: 22/01 · Parallel with: 22/03, 22/04 (disjoint files)

## Decisions you need
D6 (activity_log columns), D8 (what to log) — run `grep -E '^\| D(6|8) ' 00-README.md`.

## Read first
- `supabase/functions/create-business-admin/index.js` (whole file, ~65 lines): the caller lookup (`caller.user`), the branch lookup block, the profile insert, and the final `return json({ user_id, email })`.

## Scope (files you own)
- `supabase/functions/create-business-admin/index.js`

## Tasks
1. **Capture names.** When `branch_id` is given, also select the branch `name` in the existing branch lookup. Select the company `name` in the existing company lookup (`select("id,name")`).
2. **Log after success.** After the profile insert succeeds and before the final return, insert one row with the service-role client `admin.from("activity_log").insert({ entity: "login", action: "created", entity_id: created.user.id, entity_name: email, company_id, company_name: company.name, actor_id: caller.user.id, actor_email: caller.user.email, details: { email, branch_id: branch_id ?? null, branch_name: branch?.name ?? null } })`. Await it but ignore its error (log with `console.error` only): a failed log must not fail the request, because the user and profile already exist. Keep `branch` in scope for this (declare it outside the `if (branch_id != null)` block).
3. **Nothing else changes:** validation, status codes, rollback on profile failure, CORS.

## Done when
- Re-read the file once: every earlier path returns the same responses; the log insert is the only new call and cannot change the response.
- No test runner or Deno here, so say in `## Result` that it was NOT executed and that the user must redeploy `create-business-admin` after migration 22/01 is applied. Append `## Result`.

## Result
Changed `supabase/functions/create-business-admin/index.js` only: company select now `id,name`; branch select now `id,name,company_id` with `branch` declared outside the `if`; after the profile insert, an awaited `activity_log` insert (D8 payload) whose error is only `console.error`'d. Validation, status codes, rollback and CORS are untouched.
NOT executed: no Deno or test runner here; verified by re-reading only. The user must redeploy `create-business-admin` after migration 22/01 is applied (until then the log insert fails harmlessly and is logged).
