-- =====================================================================================
-- Global currency. See docs/plans/24-global-currency/00-README.md (J1-J4).
-- app_settings singleton, set_currency, payments use the global currency, 3 decimals.
-- =====================================================================================

-- ---------- 1. app_settings (J1) ----------
create table public.app_settings (
  id boolean primary key default true check (id),
  currency_code text not null default 'KWD' check (currency_code ~ '^[A-Z]{3}$'),
  currency_symbol text not null default 'KD'
    check (char_length(currency_symbol) between 1 and 6 and currency_symbol !~ '[[:cntrl:]]'),
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to authenticated;
create policy app_settings_super on public.app_settings for select to authenticated
  using (public.current_app_role() = 'super_admin');
insert into public.app_settings (id) values (true);

-- ---------- 2. Payments columns (J3, J4) ----------
alter table public.payments alter column amount type numeric(12,3);
do $$
declare v_name text;
begin
  select c.conname into v_name from pg_constraint c
  where c.conrelid = 'public.payments'::regclass and c.contype = 'c'
    and pg_get_constraintdef(c.oid) like '%currency%';
  if v_name is not null then
    execute format('alter table public.payments drop constraint %I', v_name);
  end if;
end $$;
alter table public.payments add constraint payments_currency_check check (currency ~ '^[A-Z]{3}$');
alter table public.payments alter column currency set default 'KWD';

-- ---------- 3. Activity entity (J4) ----------
do $$
declare v_name text;
begin
  select c.conname into v_name from pg_constraint c
  where c.conrelid = 'public.activity_log'::regclass and c.contype = 'c'
    and pg_get_constraintdef(c.oid) like '%entity%';
  if v_name is not null then
    execute format('alter table public.activity_log drop constraint %I', v_name);
  end if;
end $$;
alter table public.activity_log add constraint activity_log_entity_check
  check (entity in ('company','branch','login','setting'));

-- ---------- 4. record_payment / update_payment (J3, J4) ----------
-- p_currency is ignored: the global currency applies (plan 24)
create or replace function public.record_payment(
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

  p_amount := round(p_amount, 3);
  if p_amount is null or p_amount <= 0 or p_amount >= 10000000000 then
    raise exception 'invalid amount' using errcode = '22023';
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
  values (p_company_id, p_amount, (select s.currency_code from public.app_settings s), p_start, p_end, p_method, p_reference, p_note)
  returning id into v_id;
  insert into public.payment_branches (payment_id, branch_id) select v_id, unnest(v_ids);

  insert into public.payment_activity (payment_id, company_id, action, actor_id, actor_email, details)
  values (v_id, p_company_id, 'created', auth.uid(),
          (select u.email from auth.users u where u.id = auth.uid()),
          jsonb_build_object('before', null, 'after', public.payment_snapshot(v_id)));
  return v_id;
end $$;

-- p_currency is ignored: the global currency applies (plan 24)
create or replace function public.update_payment(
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

  p_amount := round(p_amount, 3);
  if p_amount is null or p_amount <= 0 or p_amount >= 10000000000 then
    raise exception 'invalid amount' using errcode = '22023';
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
  set amount = p_amount, start_date = p_start, end_date = p_end,
      method = p_method, reference = p_reference, note = p_note, updated_at = now()
  where id = p_id;
  delete from public.payment_branches where payment_id = p_id;
  insert into public.payment_branches (payment_id, branch_id) select p_id, unnest(v_ids);

  insert into public.payment_activity (payment_id, company_id, action, actor_id, actor_email, details)
  values (p_id, v_company_id, 'updated', auth.uid(),
          (select u.email from auth.users u where u.id = auth.uid()),
          jsonb_build_object('before', v_before, 'after', public.payment_snapshot(p_id)));
end $$;

-- ---------- 5. set_currency (J2, J4) ----------
create function public.set_currency(p_code text, p_symbol text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_old public.app_settings;
  v_changes jsonb := '{}'::jsonb;
begin
  if public.current_app_role() is distinct from 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  p_code := upper(btrim(p_code));
  p_symbol := btrim(p_symbol);
  if p_code is null or p_code !~ '^[A-Z]{3}$' then
    raise exception 'invalid currency' using errcode = '22023';
  end if;
  if p_symbol is null or char_length(p_symbol) not between 1 and 6 or p_symbol ~ '[[:cntrl:]]' then
    raise exception 'invalid symbol' using errcode = '22023';
  end if;

  select * into v_old from public.app_settings for update;
  update public.app_settings set currency_code = p_code, currency_symbol = p_symbol, updated_at = now();

  if v_old.currency_code <> p_code then
    v_changes := v_changes || jsonb_build_object('currency_code', jsonb_build_object('from', v_old.currency_code, 'to', p_code));
  end if;
  if v_old.currency_symbol <> p_symbol then
    v_changes := v_changes || jsonb_build_object('currency_symbol', jsonb_build_object('from', v_old.currency_symbol, 'to', p_symbol));
  end if;
  if v_changes <> '{}'::jsonb then
    insert into public.activity_log (entity, entity_name, action, actor_id, actor_email, details)
    values ('setting', 'Currency', 'edited', auth.uid(),
            (select u.email from auth.users u where u.id = auth.uid()),
            jsonb_build_object('changes', v_changes));
  end if;
end $$;

revoke all on function public.set_currency(text, text) from public, anon;
grant execute on function public.set_currency(text, text) to authenticated;
