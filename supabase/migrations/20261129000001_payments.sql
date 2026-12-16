-- =====================================================================================
-- Payments and access. See docs/plans/21-payments-and-access/00-README.md (B1-B8).
-- Additive only, but applying it LOCKS every branch (no covering payment = not accepting
-- feedback) until payments are recorded (B12).
--   1. payments, payment_branches, payment_activity + RLS (B1, B2)
--   2. branch_is_paid() access rule (B4)
--   3. record_payment / update_payment / delete_payment (B3)
--   4. get_feedback_form gains 'accepting' (B5)
--   5. submit_feedback refuses an unpaid branch (B6)
--   6. subscription_status() (B8)
-- =====================================================================================

-- ---------- 1. Tables (B1, B2) ----------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'INR' check (currency in ('AED','INR','USD','EUR','GBP','SAR','QAR')),
  start_date date not null,
  end_date date not null,
  method text not null default 'bank_transfer'
    check (method in ('bank_transfer','cash','cheque','card','upi','other')),
  reference text check (char_length(reference) <= 100),
  note text check (char_length(note) <= 1000),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table public.payment_branches (
  payment_id uuid not null references public.payments(id) on delete cascade,
  branch_id uuid not null references public.branches(id),
  primary key (payment_id, branch_id)
);
create index payment_branches_branch_id_idx on public.payment_branches (branch_id);

-- payment_id has no foreign key on purpose: entries survive the payment's deletion.
create table public.payment_activity (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null,
  company_id uuid not null references public.companies(id),
  action text not null check (action in ('created','updated','deleted')),
  actor_id uuid,
  actor_email text,
  details jsonb not null,
  created_at timestamptz not null default now()
);
create index payment_activity_company_created_idx on public.payment_activity (company_id, created_at desc);

alter table public.payments enable row level security;
alter table public.payment_branches enable row level security;
alter table public.payment_activity enable row level security;

revoke all on public.payments, public.payment_branches, public.payment_activity from anon, authenticated;
grant select on public.payments, public.payment_branches, public.payment_activity to authenticated;

create policy payments_super on public.payments for select to authenticated
  using (public.current_app_role() = 'super_admin');
create policy payment_branches_super on public.payment_branches for select to authenticated
  using (public.current_app_role() = 'super_admin');
create policy payment_activity_super on public.payment_activity for select to authenticated
  using (public.current_app_role() = 'super_admin');

-- ---------- 2. Access rule (B4). India date, both ends inclusive ----------
create function public.branch_is_paid(p_branch_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.payment_branches pb
    join public.payments p on p.id = pb.payment_id
    where pb.branch_id = p_branch_id
      and (now() at time zone 'Asia/Kolkata')::date between p.start_date and p.end_date
  )
$$;

revoke all on function public.branch_is_paid(uuid) from public, anon, authenticated;

-- ---------- 3. Write RPCs (B3). Super admin only; each call logs one activity row ----------
-- Snapshot for the activity log; branch_ids sorted. Null when the payment does not exist.
create function public.payment_snapshot(p_id uuid) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'amount', p.amount,
    'currency', p.currency,
    'start_date', p.start_date,
    'end_date', p.end_date,
    'method', p.method,
    'reference', p.reference,
    'note', p.note,
    'branch_ids', to_jsonb(array(
      select pb.branch_id from public.payment_branches pb where pb.payment_id = p.id order by pb.branch_id))
  )
  from public.payments p
  where p.id = p_id
$$;

revoke all on function public.payment_snapshot(uuid) from public, anon, authenticated;

create function public.record_payment(
  p_company_id uuid, p_amount numeric, p_currency text, p_start date, p_end date,
  p_method text, p_reference text, p_note text, p_branch_ids uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_ids uuid[];
  v_id uuid;
begin
  if public.current_app_role() is distinct from 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.companies c where c.id = p_company_id) then
    raise exception 'unknown company' using errcode = 'P0002';
  end if;

  p_amount := round(p_amount, 2);
  if p_amount is null or p_amount <= 0 or p_amount >= 10000000000 then
    raise exception 'invalid amount' using errcode = '22023';
  end if;
  if p_currency is null or p_currency not in ('AED','INR','USD','EUR','GBP','SAR','QAR') then
    raise exception 'invalid currency' using errcode = '22023';
  end if;
  if p_method is null or p_method not in ('bank_transfer','cash','cheque','card','upi','other') then
    raise exception 'invalid method' using errcode = '22023';
  end if;
  if p_start is null or p_end is null or p_end < p_start then
    raise exception 'invalid dates' using errcode = '22023';
  end if;
  p_reference := nullif(btrim(p_reference), '');
  p_note := nullif(btrim(p_note), '');
  if char_length(p_reference) > 100 or char_length(p_note) > 1000 then
    raise exception 'text too long' using errcode = '22023';
  end if;
  -- A null element stays in the list and fails the company check.
  select coalesce(array_agg(distinct u.id), '{}') into v_ids from unnest(coalesce(p_branch_ids, '{}'::uuid[])) as u(id);
  if cardinality(v_ids) = 0
     or (select count(*) from public.branches b where b.id = any(v_ids) and b.company_id = p_company_id)
        <> cardinality(v_ids) then
    raise exception 'invalid branches' using errcode = '22023';
  end if;

  insert into public.payments (company_id, amount, currency, start_date, end_date, method, reference, note)
  values (p_company_id, p_amount, p_currency, p_start, p_end, p_method, p_reference, p_note)
  returning id into v_id;
  insert into public.payment_branches (payment_id, branch_id) select v_id, unnest(v_ids);

  insert into public.payment_activity (payment_id, company_id, action, actor_id, actor_email, details)
  values (v_id, p_company_id, 'created', auth.uid(),
          (select u.email from auth.users u where u.id = auth.uid()),
          jsonb_build_object('before', null, 'after', public.payment_snapshot(v_id)));
  return v_id;
end $$;

-- The company cannot change; the branch set is replaced.
create function public.update_payment(
  p_id uuid, p_amount numeric, p_currency text, p_start date, p_end date,
  p_method text, p_reference text, p_note text, p_branch_ids uuid[]
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_company_id uuid;
  v_ids uuid[];
  v_before jsonb;
begin
  if public.current_app_role() is distinct from 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select p.company_id into v_company_id from public.payments p where p.id = p_id for update;
  if not found then raise exception 'unknown payment' using errcode = 'P0002'; end if;

  p_amount := round(p_amount, 2);
  if p_amount is null or p_amount <= 0 or p_amount >= 10000000000 then
    raise exception 'invalid amount' using errcode = '22023';
  end if;
  if p_currency is null or p_currency not in ('AED','INR','USD','EUR','GBP','SAR','QAR') then
    raise exception 'invalid currency' using errcode = '22023';
  end if;
  if p_method is null or p_method not in ('bank_transfer','cash','cheque','card','upi','other') then
    raise exception 'invalid method' using errcode = '22023';
  end if;
  if p_start is null or p_end is null or p_end < p_start then
    raise exception 'invalid dates' using errcode = '22023';
  end if;
  p_reference := nullif(btrim(p_reference), '');
  p_note := nullif(btrim(p_note), '');
  if char_length(p_reference) > 100 or char_length(p_note) > 1000 then
    raise exception 'text too long' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct u.id), '{}') into v_ids from unnest(coalesce(p_branch_ids, '{}'::uuid[])) as u(id);
  if cardinality(v_ids) = 0
     or (select count(*) from public.branches b where b.id = any(v_ids) and b.company_id = v_company_id)
        <> cardinality(v_ids) then
    raise exception 'invalid branches' using errcode = '22023';
  end if;

  v_before := public.payment_snapshot(p_id);
  update public.payments
  set amount = p_amount, currency = p_currency, start_date = p_start, end_date = p_end,
      method = p_method, reference = p_reference, note = p_note, updated_at = now()
  where id = p_id;
  delete from public.payment_branches where payment_id = p_id;
  insert into public.payment_branches (payment_id, branch_id) select p_id, unnest(v_ids);

  insert into public.payment_activity (payment_id, company_id, action, actor_id, actor_email, details)
  values (p_id, v_company_id, 'updated', auth.uid(),
          (select u.email from auth.users u where u.id = auth.uid()),
          jsonb_build_object('before', v_before, 'after', public.payment_snapshot(p_id)));
end $$;

create function public.delete_payment(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_company_id uuid;
  v_before jsonb;
begin
  if public.current_app_role() is distinct from 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select p.company_id into v_company_id from public.payments p where p.id = p_id for update;
  if not found then raise exception 'unknown payment' using errcode = 'P0002'; end if;

  v_before := public.payment_snapshot(p_id);
  delete from public.payments where id = p_id;

  insert into public.payment_activity (payment_id, company_id, action, actor_id, actor_email, details)
  values (p_id, v_company_id, 'deleted', auth.uid(),
          (select u.email from auth.users u where u.id = auth.uid()),
          jsonb_build_object('before', v_before, 'after', null));
end $$;

revoke all on function
  public.record_payment(uuid, numeric, text, date, date, text, text, text, uuid[]),
  public.update_payment(uuid, numeric, text, date, date, text, text, text, uuid[]),
  public.delete_payment(uuid)
  from public, anon;
grant execute on function
  public.record_payment(uuid, numeric, text, date, date, text, text, text, uuid[]),
  public.update_payment(uuid, numeric, text, date, date, text, text, text, uuid[]),
  public.delete_payment(uuid)
  to authenticated;

-- ---------- 4. Form RPC (B5). Same body, signature and grants plus 'accepting' ----------
drop function public.get_feedback_form(text);

-- Not found (null) when the branch, company, subcategory or category is inactive.
-- keywords = the branch's effective active keywords in position order (max 10); none = [].
-- ai_enabled = AI is switched on and the active provider has a saved key and a passed test.
-- accepting = a payment covers the branch today (India date); the object is still returned when false.
create function public.get_feedback_form(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'branch_name', b.name,
    'company_name', c.name,
    'google_place_id', b.google_place_id,
    'category_name', k.name,
    'subcategory_name', s.name,
    'keywords', coalesce((
      select jsonb_agg(jsonb_build_object('id', w.id, 'label', w.label) order by e.pos)
      from public.effective_keyword_ids(b.id) e
      join public.keywords w on w.id = e.keyword_id and w.is_active
    ), '[]'::jsonb),
    'ai_enabled', coalesce((
      select a.is_enabled and exists (
        select 1 from public.ai_providers p
        where p.provider = a.active_provider and p.secret_id is not null and p.last_test_ok
      )
      from public.ai_settings a
    ), false),
    'accepting', public.branch_is_paid(b.id)
  )
  from public.branches b
  join public.companies c on c.id = b.company_id and c.is_active
  join public.subcategories s on s.id = c.subcategory_id and s.is_active
  join public.categories k on k.id = s.category_id and k.is_active
  where b.slug = p_slug and b.is_active
$$;

revoke all on function public.get_feedback_form(text) from public;
grant execute on function public.get_feedback_form(text) to anon, authenticated;

-- ---------- 5. Submit guard (B6). Same body, signature and grants plus the paid check ----------
drop function public.submit_feedback(text, int, uuid[], text, text);

create function public.submit_feedback(
  p_slug text, p_rating int, p_keyword_ids uuid[], p_comment text, p_contact text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_branch public.branches%rowtype;
  v_ids uuid[];
  v_out jsonb;
  v_hash text;
  v_id uuid;
begin
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'invalid rating' using errcode = '22023';
  end if;
  p_comment := nullif(btrim(p_comment), '');
  p_contact := nullif(btrim(p_contact), '');
  if char_length(p_comment) > 2000 or char_length(p_contact) > 200 then
    raise exception 'text too long' using errcode = '22023';
  end if;

  -- Distinct ids, kept in the order the customer first picked them. A null element stays in
  -- the list and is rejected below as an unknown keyword.
  select coalesce(array_agg(x.id order by x.pos), '{}') into v_ids
  from (
    select u.id, min(u.pos) as pos
    from unnest(coalesce(p_keyword_ids, '{}'::uuid[])) with ordinality as u(id, pos)
    group by u.id
  ) x;
  if cardinality(v_ids) > 10 then
    raise exception 'too many keywords' using errcode = '22023';
  end if;

  select b.* into v_branch from public.branches b where b.slug = p_slug and b.is_active;
  if not found then raise exception 'unknown branch' using errcode = 'P0002'; end if;
  perform 1
    from public.companies c
    join public.subcategories s on s.id = c.subcategory_id and s.is_active
    join public.categories k on k.id = s.category_id and k.is_active
    where c.id = v_branch.company_id and c.is_active;
  if not found then raise exception 'unknown branch' using errcode = 'P0002'; end if;

  if not public.branch_is_paid(v_branch.id) then
    raise exception 'subscription inactive' using errcode = '55000';
  end if;

  -- Flood control: 30 submissions / 10 min per branch per client address.
  v_hash := nullif(split_part(coalesce(
    current_setting('request.headers', true)::jsonb ->> 'x-forwarded-for', ''), ',', 1), '');
  if v_hash is not null then
    v_hash := md5(v_hash);
    if (select count(*) from public.feedback_submissions
        where branch_id = v_branch.id and client_hash = v_hash
          and created_at > now() - interval '10 minutes') >= 30 then
      raise exception 'too many submissions' using errcode = '54000';
    end if;
  end if;

  -- Every id must be an active keyword in the branch's effective set.
  if (select count(*) from public.effective_keyword_ids(v_branch.id) e
      join public.keywords w on w.id = e.keyword_id and w.is_active
      where e.keyword_id = any(v_ids))
     <> cardinality(v_ids) then
    raise exception 'unknown keyword' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'label', w.label) order by u.pos), '[]'::jsonb)
    into v_out
    from unnest(v_ids) with ordinality as u(id, pos)
    join public.keywords w on w.id = u.id;

  insert into public.feedback_submissions
    (branch_id, company_id, rating, keywords, comment, contact, client_hash)
  values (v_branch.id, v_branch.company_id, p_rating, v_out, p_comment, p_contact, v_hash)
  returning id into v_id;
  return v_id;
end $$;

revoke all on function public.submit_feedback(text, int, uuid[], text, text) from public;
grant execute on function public.submit_feedback(text, int, uuid[], text, text) to anon, authenticated;

-- ---------- 6. Subscription status (B8). Reminder data only, no amounts ----------
-- Scope: super admin = all; company login = its company; branch login = its branch; else none.
-- paid_through = latest end_date of the branch's payments (for a covered branch that is the
-- latest end >= today, so a booked renewal counts).
-- shortcut: a gap between the current payment and a later one is not detected; upgrade if that happens.
create function public.subscription_status() returns table (
  branch_id uuid, branch_name text, company_id uuid, company_name text,
  paid_through date, days_left int, state text
)
language sql stable security definer set search_path = public as $$
  with x as (
    select b.id as bid, b.name as bname, c.id as cid, c.name as cname,
           (now() at time zone 'Asia/Kolkata')::date as today,
           public.branch_is_paid(b.id) as covered,
           (select max(p.end_date) from public.payment_branches pb
            join public.payments p on p.id = pb.payment_id
            where pb.branch_id = b.id) as last_end
    from public.branches b
    join public.companies c on c.id = b.company_id and c.is_active
    where b.is_active
      and (public.current_app_role() = 'super_admin'
           or (public.current_app_role() = 'business_admin'
               and c.id = public.current_company_id()
               and (public.current_branch_id() is null or b.id = public.current_branch_id())))
  )
  select bid, bname, cid, cname, last_end,
         case when covered then last_end - today end,
         case when not covered then 'inactive'
              when last_end - today > 7 then 'active'
              else 'due_soon' end
  from x
  order by cname, bname
$$;

revoke all on function public.subscription_status() from public, anon;
grant execute on function public.subscription_status() to authenticated;
