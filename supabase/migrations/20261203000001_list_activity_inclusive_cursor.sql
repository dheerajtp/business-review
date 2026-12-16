-- list_activity: inclusive cursor (plan 23, E2).
-- Rows written in one transaction share created_at, so a strict `<` cursor skipped
-- siblings of the last row on the page. `<=` returns them again; the client drops
-- rows it already has by id.
create or replace function public.list_activity(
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
    and (p_before is null or x.at <= p_before)
  order by x.at desc, x.id
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

revoke all on function public.list_activity(text, uuid, int, timestamptz) from public, anon;
grant execute on function public.list_activity(text, uuid, int, timestamptz) to authenticated;
