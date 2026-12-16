-- =====================================================================================
-- Activity log and company delete. See docs/plans/22-companies-list-payments/00-README.md
-- (D4-D9). Apply BEFORE redeploying create-business-admin (D12).
--   1. payment_activity loses its company foreign key (D5)
--   2. activity_log table + RLS (D6)
--   3. company / branch change triggers (D7)
--   4. delete_company: irreversible (D4)
--   5. list_activity (D9)
-- =====================================================================================

-- ---------- 1. Payment activity survives company deletion (D5) ----------
do $$
declare v_name text;
begin
  select c.conname into v_name
  from pg_constraint c
  where c.conrelid = 'public.payment_activity'::regclass
    and c.confrelid = 'public.companies'::regclass
    and c.contype = 'f';
  if v_name is null then
    raise notice 'payment_activity has no foreign key to companies';
  else
    execute format('alter table public.payment_activity drop constraint %I', v_name);
  end if;
end $$;

-- ---------- 2. Table (D6). No foreign keys on purpose: entries survive deletes ----------
create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  entity text not null check (entity in ('company','branch','login')),
  entity_id uuid,
  entity_name text,
  company_id uuid,
  company_name text,
  action text not null check (action in ('created','edited','archived','restored','deleted')),
  actor_id uuid,
  actor_email text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index activity_log_created_idx on public.activity_log (created_at desc);
create index activity_log_company_created_idx on public.activity_log (company_id, created_at desc);

alter table public.activity_log enable row level security;
revoke all on public.activity_log from anon, authenticated;
grant select on public.activity_log to authenticated;
create policy activity_log_super on public.activity_log for select to authenticated
  using (public.current_app_role() = 'super_admin');

-- ---------- 3. Triggers (D7). updated_at-style columns are not tracked ----------
create function public.activity_company_changes() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_email text := (select u.email from auth.users u where u.id = auth.uid());
  v_changes jsonb := '{}'::jsonb;
begin
  if tg_op = 'INSERT' then
    insert into public.activity_log (entity, entity_id, entity_name, company_id, company_name, action, actor_id, actor_email, details)
    values ('company', new.id, new.name, new.id, new.name, 'created', auth.uid(), v_email, jsonb_build_object('name', new.name));
    return null;
  end if;

  if old.is_active and not new.is_active then
    insert into public.activity_log (entity, entity_id, entity_name, company_id, company_name, action, actor_id, actor_email)
    values ('company', new.id, new.name, new.id, new.name, 'archived', auth.uid(), v_email);
  elsif not old.is_active and new.is_active then
    insert into public.activity_log (entity, entity_id, entity_name, company_id, company_name, action, actor_id, actor_email)
    values ('company', new.id, new.name, new.id, new.name, 'restored', auth.uid(), v_email);
  end if;

  if old.name is distinct from new.name then
    v_changes := v_changes || jsonb_build_object('name', jsonb_build_object('from', old.name, 'to', new.name));
  end if;
  if old.subcategory_id is distinct from new.subcategory_id then
    v_changes := v_changes || jsonb_build_object('subcategory_id',
      jsonb_build_object('from', old.subcategory_id, 'to', new.subcategory_id));
  end if;
  if v_changes <> '{}'::jsonb then
    insert into public.activity_log (entity, entity_id, entity_name, company_id, company_name, action, actor_id, actor_email, details)
    values ('company', new.id, new.name, new.id, new.name, 'edited', auth.uid(), v_email,
            jsonb_build_object('changes', v_changes));
  end if;
  return null;
end $$;

create function public.activity_branch_changes() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_email text := (select u.email from auth.users u where u.id = auth.uid());
  v_company_name text := (select c.name from public.companies c where c.id = new.company_id);
  v_changes jsonb := '{}'::jsonb;
begin
  if tg_op = 'INSERT' then
    insert into public.activity_log (entity, entity_id, entity_name, company_id, company_name, action, actor_id, actor_email, details)
    values ('branch', new.id, new.name, new.company_id, v_company_name, 'created', auth.uid(), v_email,
            jsonb_build_object('name', new.name));
    return null;
  end if;

  if old.is_active and not new.is_active then
    insert into public.activity_log (entity, entity_id, entity_name, company_id, company_name, action, actor_id, actor_email)
    values ('branch', new.id, new.name, new.company_id, v_company_name, 'archived', auth.uid(), v_email);
  elsif not old.is_active and new.is_active then
    insert into public.activity_log (entity, entity_id, entity_name, company_id, company_name, action, actor_id, actor_email)
    values ('branch', new.id, new.name, new.company_id, v_company_name, 'restored', auth.uid(), v_email);
  end if;

  if old.name is distinct from new.name then
    v_changes := v_changes || jsonb_build_object('name', jsonb_build_object('from', old.name, 'to', new.name));
  end if;
  if old.google_place_id is distinct from new.google_place_id then
    v_changes := v_changes || jsonb_build_object('google_place_id',
      jsonb_build_object('from', old.google_place_id, 'to', new.google_place_id));
  end if;
  if v_changes <> '{}'::jsonb then
    insert into public.activity_log (entity, entity_id, entity_name, company_id, company_name, action, actor_id, actor_email, details)
    values ('branch', new.id, new.name, new.company_id, v_company_name, 'edited', auth.uid(), v_email,
            jsonb_build_object('changes', v_changes));
  end if;
  return null;
end $$;

revoke all on function public.activity_company_changes(), public.activity_branch_changes()
  from public, anon, authenticated;

create trigger activity_company_changes
  after insert or update on public.companies
  for each row execute function public.activity_company_changes();
create trigger activity_branch_changes
  after insert or update on public.branches
  for each row execute function public.activity_branch_changes();

-- ---------- 4. delete_company (D4). Irreversible by design ----------
create function public.delete_company(p_company_id uuid, p_confirm_name text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_company public.companies%rowtype;
  v_branches jsonb;
  v_counts jsonb;
begin
  if public.current_app_role() is distinct from 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select c.* into v_company from public.companies c where c.id = p_company_id for update;
  if not found then raise exception 'unknown company' using errcode = 'P0002'; end if;
  if v_company.is_active then
    raise exception 'company must be archived' using errcode = '22023';
  end if;
  if btrim(p_confirm_name) is distinct from v_company.name then
    raise exception 'name does not match' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(b.name order by b.name), '[]'::jsonb) into v_branches
  from public.branches b where b.company_id = p_company_id;
  v_counts := jsonb_build_object(
    'branches', jsonb_array_length(v_branches),
    'logins', (select count(*) from public.profiles p where p.company_id = p_company_id),
    'feedback', (select count(*) from public.feedback_submissions f where f.company_id = p_company_id),
    'payments', (select count(*) from public.payments p where p.company_id = p_company_id));

  delete from public.payments where company_id = p_company_id; -- cascades payment_branches
  delete from public.feedback_submissions where company_id = p_company_id;
  delete from public.branch_keywords
    where branch_id in (select b.id from public.branches b where b.company_id = p_company_id);
  delete from public.company_keywords where company_id = p_company_id;
  -- cascades the login profiles
  delete from auth.users where id in (select p.user_id from public.profiles p where p.company_id = p_company_id);
  delete from public.branches where company_id = p_company_id;
  delete from public.companies where id = p_company_id;

  insert into public.activity_log (entity, entity_id, entity_name, company_id, company_name, action, actor_id, actor_email, details)
  values ('company', p_company_id, v_company.name, p_company_id, v_company.name, 'deleted', auth.uid(),
          (select u.email from auth.users u where u.id = auth.uid()),
          jsonb_build_object('name', v_company.name, 'branches', v_branches, 'counts', v_counts));
end $$;

revoke all on function public.delete_company(uuid, text) from public, anon;
grant execute on function public.delete_company(uuid, text) to authenticated;

-- ---------- 5. list_activity (D9). Super admin only; activity_log + payment_activity ----------
create function public.list_activity(
  p_entity text default null, p_company_id uuid default null,
  p_limit int default 50, p_before timestamptz default null
) returns table (
  id uuid, at timestamptz, entity text, entity_id uuid, action text, actor_email text,
  company_id uuid, company_name text, entity_name text, details jsonb
)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.current_app_role() is distinct from 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  select x.id, x.at, x.entity, x.entity_id, x.action, x.actor_email,
         x.company_id, x.company_name, x.entity_name, x.details
  from (
    select a.id, a.created_at as at, a.entity, a.entity_id, a.action, a.actor_email,
           a.company_id, a.company_name, a.entity_name, a.details
    from public.activity_log a
    union all
    -- payment_activity stores 'updated'; the activity UI expects 'edited'
    select pa.id, pa.created_at, 'payment'::text, pa.payment_id,
           case when pa.action = 'updated' then 'edited' else pa.action end, pa.actor_email,
           pa.company_id,
           coalesce((select c.name from public.companies c where c.id = pa.company_id),
                    (select al.company_name from public.activity_log al
                     where al.company_id = pa.company_id and al.entity = 'company' and al.action = 'deleted'
                     limit 1)),
           null::text, pa.details
    from public.payment_activity pa
  ) x
  where (p_entity is null or x.entity = p_entity)
    and (p_company_id is null or x.company_id = p_company_id)
    and (p_before is null or x.at < p_before)
  order by x.at desc, x.id
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

revoke all on function public.list_activity(text, uuid, int, timestamptz) from public, anon;
grant execute on function public.list_activity(text, uuid, int, timestamptz) to authenticated;
