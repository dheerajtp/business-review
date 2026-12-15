-- =====================================================================================
-- Branch-scoped business-admin logins. See docs/plans/19-branch-logins/00-README.md (Z1-Z5).
-- Additive only, no data change: every existing profile keeps branch_id null, which means a
-- company-wide login and behaves exactly as before.
--   1. profiles.branch_id + checks (Z1)
--   2. current_branch_id() helper (Z2)
--   3. RLS narrowing of branches_own, feedback_own, branch_keywords_own (Z3)
--   4. Branch guard in set_branch_keywords / set_company_keywords (Z4)
--   5. list_business_admins also returns the login's branch (Z5)
-- =====================================================================================

-- ---------- 1. Column and checks (Z1) ----------
alter table public.profiles
  add column branch_id uuid references public.branches(id) on delete cascade,
  add constraint profiles_branch_only_business_admin check (branch_id is null or role = 'business_admin');

create function public.profiles_branch_matches_company() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.branch_id is not null and not exists (
    select 1 from public.branches b where b.id = new.branch_id and b.company_id = new.company_id
  ) then
    raise exception 'branch does not belong to company' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger profiles_branch_matches_company
  before insert or update on public.profiles
  for each row execute function public.profiles_branch_matches_company();

-- ---------- 2. Helper (Z2). Mirrors current_company_id() ----------
create function public.current_branch_id() returns uuid
language sql stable security definer set search_path = public as
$$ select branch_id from public.profiles where user_id = auth.uid() $$;

revoke all on function public.current_branch_id() from public;
grant execute on function public.current_branch_id() to authenticated;

-- ---------- 3. RLS narrowing (Z3). A null current_branch_id() keeps the old condition ----------
drop policy branches_own on public.branches;
create policy branches_own on public.branches for select to authenticated
  using (company_id = public.current_company_id()
         and (public.current_branch_id() is null or id = public.current_branch_id()));

drop policy feedback_own on public.feedback_submissions;
create policy feedback_own on public.feedback_submissions for select to authenticated
  using (company_id = public.current_company_id()
         and (public.current_branch_id() is null or branch_id = public.current_branch_id()));

drop policy branch_keywords_own on public.branch_keywords;
create policy branch_keywords_own on public.branch_keywords for select to authenticated
  using (public.current_app_role() = 'business_admin' and exists (
    select 1 from public.branches b
    where b.id = branch_keywords.branch_id and b.company_id = public.current_company_id())
    and (public.current_branch_id() is null or branch_keywords.branch_id = public.current_branch_id()));

-- ---------- 4. Keyword RPCs (Z4). Bodies unchanged except the branch guard ----------
create or replace function public.set_branch_keywords(p_branch_id uuid, p_keyword_ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_role text := public.current_app_role();
  v_company_id uuid;
  v_ids uuid[];
  v_bad int;
begin
  if v_role is null or v_role not in ('super_admin', 'business_admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  -- Lock the branch row so concurrent saves for the same branch run one after the other.
  select b.company_id into v_company_id from public.branches b where b.id = p_branch_id for update;
  if not found then raise exception 'unknown branch' using errcode = 'P0002'; end if;
  if v_role = 'business_admin' and v_company_id is distinct from public.current_company_id() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- A branch login may only write its own branch.
  if v_role = 'business_admin' and public.current_branch_id() is not null
     and p_branch_id is distinct from public.current_branch_id() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  -- Distinct ids kept at their first position; count the ones that are not an active keyword
  -- (a null element never matches, so it counts as unknown).
  select coalesce(array_agg(x.id order by x.pos), '{}'), count(*) filter (where w.id is null)
    into v_ids, v_bad
  from (
    select u.id, min(u.pos) as pos
    from unnest(coalesce(p_keyword_ids, '{}'::uuid[])) with ordinality as u(id, pos)
    group by u.id
  ) x
  left join public.keywords w on w.id = x.id and w.is_active;

  if cardinality(v_ids) > 10 then
    raise exception 'too many keywords' using errcode = '22023';
  end if;
  if v_bad > 0 then
    raise exception 'unknown keyword' using errcode = '22023';
  end if;

  delete from public.branch_keywords where branch_id = p_branch_id;
  insert into public.branch_keywords (branch_id, keyword_id, position)
  select p_branch_id, u.id, u.pos
  from unnest(v_ids) with ordinality as u(id, pos);
end $$;

revoke all on function public.set_branch_keywords(uuid, uuid[]) from public;
grant execute on function public.set_branch_keywords(uuid, uuid[]) to authenticated;

create or replace function public.set_company_keywords(p_company_id uuid, p_keyword_ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_role text := public.current_app_role();
  v_ids uuid[];
  v_bad int;
begin
  if v_role is null or v_role not in ('super_admin', 'business_admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  -- Lock the company row so concurrent saves for the same company run one after the other.
  perform 1 from public.companies c where c.id = p_company_id for update;
  if not found then raise exception 'unknown company' using errcode = 'P0002'; end if;
  if v_role = 'business_admin' and p_company_id is distinct from public.current_company_id() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- A branch login cannot change company-wide picks.
  if v_role = 'business_admin' and public.current_branch_id() is not null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  -- Distinct ids kept at their first position; count the ones that are not an active keyword
  -- (a null element never matches, so it counts as unknown).
  select coalesce(array_agg(x.id order by x.pos), '{}'), count(*) filter (where w.id is null)
    into v_ids, v_bad
  from (
    select u.id, min(u.pos) as pos
    from unnest(coalesce(p_keyword_ids, '{}'::uuid[])) with ordinality as u(id, pos)
    group by u.id
  ) x
  left join public.keywords w on w.id = x.id and w.is_active;

  if cardinality(v_ids) > 10 then
    raise exception 'too many keywords' using errcode = '22023';
  end if;
  if v_bad > 0 then
    raise exception 'unknown keyword' using errcode = '22023';
  end if;

  delete from public.company_keywords where company_id = p_company_id;
  insert into public.company_keywords (company_id, keyword_id, position)
  select p_company_id, u.id, u.pos
  from unnest(v_ids) with ordinality as u(id, pos);
end $$;

revoke all on function public.set_company_keywords(uuid, uuid[]) from public;
grant execute on function public.set_company_keywords(uuid, uuid[]) to authenticated;

-- ---------- 5. List RPC (Z5). Return type changes, so drop and re-create ----------
drop function public.list_business_admins(uuid);
create function public.list_business_admins(p_company_id uuid)
returns table (user_id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz,
               branch_id uuid, branch_name text)
language sql stable security definer set search_path = public as $$
  select p.user_id, u.email::text, p.created_at, u.last_sign_in_at, p.branch_id, b.name
  from public.profiles p
  join auth.users u on u.id = p.user_id
  left join public.branches b on b.id = p.branch_id
  where p.role = 'business_admin'
    and p.company_id = p_company_id
    and public.current_app_role() = 'super_admin'
  order by p.created_at
$$;

revoke all on function public.list_business_admins(uuid) from public;
grant execute on function public.list_business_admins(uuid) to authenticated;
