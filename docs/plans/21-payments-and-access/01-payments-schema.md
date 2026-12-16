# 21/01 — Migration: payments, activity log, RPCs, access rule, form and submit guards, status RPC

Plan folder: [`00-README.md`](00-README.md) · Model: Opus · Prerequisites: none · Parallel with: none

## Decisions you need
B1 (tables), B2 (activity log), B3 (write RPCs), B4 (access rule), B5 (form RPC), B6 (submit guard), B8 (status RPC) — run `grep -E '^\| B[1-6] |^\| B8 ' 00-README.md`.

## Read first
- `supabase/migrations/20261124000001_ai_test_gate.sql` section 5 (from `-- ---------- 5. Form RPC` to the `grant execute on function public.get_feedback_form` line): the exact current `get_feedback_form` to re-create.
- `supabase/migrations/20261120000001_company_keywords.sql` lines ~93 (`drop function public.submit_feedback`) and ~118–192: the exact current `submit_feedback` body, its `-- Flood control` comment, and the revoke/grant lines at ~191.
- `supabase/migrations/20261127000001_branch_logins.sql`: `current_branch_id()` and the policy/RPC/grant style; `20261128000001_update_my_branch.sql` for a small RPC example.
- `supabase/migrations/20261005000001_init.sql` lines ~99–110 (`current_app_role()`, `current_company_id()`) and the RLS block style.
- `supabase/tests/rls.sql`: `pg_temp.as_user(...)` (~line 101), how a fixture user, company and branch are inserted (Leaf Co and its branches `...0003` / `...0004`, super admin `...a1`, company login `...b1`), and the final `\echo 'ALL RLS TESTS PASSED'`.

## Scope (files you own)
- `supabase/migrations/20261129000001_payments.sql` (new)
- `supabase/tests/rls.sql` (append sections before the "user without profile sees nothing" block; change nothing existing)

## Tasks
1. **Tables and RLS (B1, B2).** Create `payments`, `payment_branches`, `payment_activity` exactly as the decisions state (columns, checks, defaults, the no-FK `payment_id` on the log). Enable RLS on all three, `revoke all ... from anon, authenticated`, `grant select ... to authenticated`, one select policy each: `using (public.current_app_role() = 'super_admin')`. Index `payment_branches (branch_id)` and `payment_activity (company_id, created_at desc)`.
2. **Access helper (B4).** `branch_is_paid(uuid)` as specified (India date via `(now() at time zone 'Asia/Kolkata')::date`), `revoke all ... from public`, no grant.
3. **Write RPCs (B3).** `record_payment`, `update_payment`, `delete_payment` with the exact signatures, errors and codes in B3. Shared rules: `forbidden` first unless `current_app_role() = 'super_admin'`; trim `p_reference`/`p_note` and store `null` when empty; `round(p_amount, 2)`; branch ids de-duplicated and every one checked against `branches.company_id = <payment company>`; `update_payment` uses the payment's existing company (company cannot change) and replaces the `payment_branches` set; lock the payment row (`for update`) in update and delete. Build the snapshot with `jsonb_build_object('amount', ..., 'currency', ..., 'start_date', ..., 'end_date', ..., 'method', ..., 'reference', ..., 'note', ..., 'branch_ids', <sorted uuid array as jsonb>)` (write one small SQL helper function `payment_snapshot(uuid)` if it avoids repeating it; keep it unexposed: `revoke all ... from public`). Insert one `payment_activity` row per call with `actor_id = auth.uid()` and `actor_email = (select email from auth.users where id = auth.uid())`.
4. **Form RPC (B5).** `drop function public.get_feedback_form(text);` then re-create it from the current definition (copy it exactly) adding `'accepting', public.branch_is_paid(b.id)` to the object. Keep the same grants (`anon, authenticated`).
5. **Submit guard (B6).** `drop function public.submit_feedback(text, int, uuid[], text, text);` then re-create it from the current definition (copy it exactly) adding the `subscription inactive` / `55000` check after the branch and company existence checks and before flood control. Re-apply the same revoke/grant as the original.
6. **Status RPC (B8).** `subscription_status()` as specified: scope by `current_app_role()`, `current_company_id()`, `current_branch_id()`; only `is_active` branches of `is_active` companies; compute `paid_through`, `days_left` and `state` per the rules in B8 (7-day threshold, India today). `revoke all ... from public; grant execute ... to authenticated`. Return no amounts.
7. **Tests in `rls.sql` (acceptance rows 1–4).** Reuse Leaf Co. Use temp payments you clean up at the end. Cover: super admin records, edits, deletes a payment (and the activity rows: 3 of them, snapshots present, row survives the deletion); company login, a branch login (create a temporary one like the plan 19 section does), and a no-profile user all get `forbidden` (42501) from the three RPCs and see zero rows in all three tables; each 22023 case (amount 0, amount too big, bad currency, bad method, end before start, empty branch list, branch of another company, reference > 100); `branch_is_paid` and `get_feedback_form(...)->>'accepting'` for: no payment, payment starting today, ending today, ending yesterday, starting tomorrow (use `current_date`-relative dates computed in the India timezone the same way the function does); `submit_feedback` on an unpaid branch fails with 55000 and adds no row, and works on a paid branch; `subscription_status()` as super admin (all), company login (own company), branch login (only its branch), no-profile user (none), with states `active`, `due_soon` (end = today + 7), `inactive`, and an upcoming renewal suppressing `due_soon`.

## Done when
- The SQL parses and was read twice against the source definitions. If Postgres or Docker is available run the README Docker test and report "ALL RLS TESTS PASSED"; otherwise state in `## Result` that it was NOT executed.
- `git diff --stat -- supabase` shows only the new migration and additions to `rls.sql` (no removed lines in `rls.sql`).
- The re-created `get_feedback_form` and `submit_feedback` differ from their originals only by the lines this task adds.
- Append `## Result`, noting the user must apply the migration and that applying it locks every branch until payments are recorded (B12).

## Result
**Status: PARTIAL.** The migration and tests are written. The full `rls.sql` run cannot pass until someone approves the fixture change below.

Changed files:
- `supabase/migrations/20261129000001_payments.sql` (new): B1 tables + RLS + indexes, B2 activity log, B4 `branch_is_paid`, B3 `record_payment` / `update_payment` / `delete_payment` + private `payment_snapshot(uuid)`, B5 `get_feedback_form` with `accepting`, B6 `submit_feedback` with the 55000 guard, B8 `subscription_status()`.
- `supabase/tests/rls.sql`: 295 added lines, 0 removed, all inserted just before the "user without profile sees nothing" block. They add a temporary branch `leaf3` (`30000000-...0005`), a branch login `...b5`, and payments `70000000-...0010/0011`, and clean all of it up at the end.

Checks:
- SQL execution: NOT RUN. There is no psql, supabase CLI or pglast, and the Docker daemon is down, so the README Docker test could not run.
- Re-created functions compared with their originals (sed + diff): `get_feedback_form` differs only by `'accepting', public.branch_is_paid(b.id)`; `submit_feedback` differs only by the 3-line 55000 check and a blank line. PASS.
- `git diff --numstat -- supabase`: `295 0 supabase/tests/rls.sql`, plus the new migration. No removed lines. PASS.

Blocker / needs approval:
- After this migration, every branch with no payment is locked, and that includes the existing test fixtures. The older `submit_feedback` tests (brew1 at ~line 257, leaf1/leaf2 ~660-716, silk1) will fail with 55000, so the full run cannot print ALL RLS TESTS PASSED yet.
- Fix: insert long-running fixture payments (2000-01-01..2999-12-31) right after the fixture branch inserts. That means brew1/silk1 after the profiles insert (~line 98), and leaf1/leaf2 after the Leaf Co branch insert (~line 524).
- I tried this, but the edit was denied as outside "append only", so I reverted it. It needs owner or orchestrator approval. The new payments sections work with or without those fixtures.

Deviations:
- `branch_is_paid` and `payment_snapshot` are revoked `from public, anon, authenticated`, not just `public`, following the repo's style for closed helpers (e.g. `ai_valid_base_url`). This keeps Supabase's default grants from exposing them.
- The write RPCs and `subscription_status` revoke `from public, anon`.
- The `submit_feedback` grant is now its own statement (same grantees as before).
- `subscription_status.paid_through` is simply the branch's latest `end_date`. For a covered branch that is the same as the latest end >= today.

For the user:
- Apply the migration manually. No database was touched.
- Applying it immediately locks every branch's QR link until payments are recorded (B12). Record payments for each live company straight away.

### Follow-up: rls.sql fixture payments (NOT executed; no database here)
- `supabase/tests/rls.sql`: added fixture payments (2000-01-01 to 2999-12-31, inserted as the superuser before any role switch): f1 Brew Co/brew1 and f2 Silk House/silk1 after the original branch insert; f3 Leaf Co/leaf1+leaf2 after the Leaf Co branch insert. Ids `70000000-...-0000000000f1..f3`, distinct from the ...10/11 ids used by the payment sections.
- Re-read the appended payment sections twice: all unpaid/expired/upcoming/55000 assertions use only leaf3 (a new branch with no fixture payment), so no delete/restore was needed. Their cleanup only touches leaf3's payments.
- Not run: no psql/Docker. Verified by reading only.
