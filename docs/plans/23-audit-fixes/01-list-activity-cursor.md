# 23/01 — Migration: list_activity inclusive cursor

Plan folder: [`00-README.md`](00-README.md) · Model: Sonnet · Prerequisites: none · Parallel with: none (migration)

## Decisions you need
E2 — run `grep -E '^\| E2 ' 00-README.md`.

## Read first
- `supabase/migrations/20261130000001_activity_and_company_delete.sql`, the whole `list_activity` function and its revoke/grant lines (end of file).
- `supabase/tests/rls.sql`: grep `list_activity` for the existing section (newest-first and `p_before` assertions) and its fixtures.

## Scope (files you own)
- `supabase/migrations/20261203000001_list_activity_inclusive_cursor.sql` (new)
- `supabase/tests/rls.sql` (append inside or after the existing `list_activity` section; change nothing existing)

## Tasks
1. **Migration.** `create or replace function public.list_activity(...)` copied exactly from the source file (same signature, return table, `stable security definer set search_path = public`, forbidden check, payment `'updated'→'edited'` mapping, deleted-company name fallback, order and limit), with only one change: `and (p_before is null or x.at <= p_before)`. Add the same `revoke all ... from public, anon; grant execute ... to authenticated;` lines. Header comment: why `<=` (rows written in one transaction share `created_at`; the client drops rows it already has by id).
2. **Test.** Two `activity_log` rows with an identical `created_at` (insert them explicitly, cleaned up by your section) and `p_before` equal to that timestamp: `list_activity(..., p_before => that timestamp)` returns both rows. Assert the first page of `p_limit => 1` plus the second page using the first row's `at` yields both ids when de-duplicated by id.

## Done when
- The SQL parses (re-read twice against the source; no psql here, say NOT executed in `## Result`).
- `git diff --stat -- supabase` shows only the new migration and additions to `rls.sql` (no removed lines). Append `## Result`; do not apply anything.

## Result
- Added `supabase/migrations/20261203000001_list_activity_inclusive_cursor.sql` (function copied from the source, only `<` became `<=`; same revoke/grant). Added a section "list_activity: inclusive cursor" to `supabase/tests/rls.sql` just before `--- activity cleanup` (two `login` rows at 2000-01-01 with company d1, removed by the existing cleanup). Diff: additions only.
- The SQL was NOT executed (no psql/Docker here); re-read against the source only.
- WARNING, existing test will fail once applied: rls.sql ~line 2551 asserts no row has `l.at >= pat` with `p_before => pat`, and ~2553 asserts the payment row is excluded. With `<=` the payment row (at = pat) is now returned, so both assertions fail. I was told to change nothing existing, so I left them. They need `>` and a payment-exclusion tweak (orchestrator decision).
- Deviation: with limit 1 and tied timestamps, page 2 using the first row's `at` returns the same row again (cursor is time-only), so the slice's "limit 1 twice yields both ids" cannot hold. The test uses `p_limit => 2` on page 2 instead. This also means the client de-dup by id cannot page past a tie of more than a page, as E2 accepts.
- Follow-up fix: rls.sql 'before filter' now uses `l.at > pat`; 'before excludes the later rows' now excludes only `action = 'deleted'`, plus new assert 'before is inclusive' (payment row present for `p_before => pat`). Not executed (no database here); re-read the diff only.
