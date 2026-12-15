-- =====================================================================================
-- Branch self-service: a branch login edits its own branch's name and Google place id.
-- See docs/plans/20-branch-self-service/00-README.md (Q3). Additive only: one new RPC,
-- no table grant or policy change. Slug, is_active and company_id are never touched.
-- =====================================================================================

create function public.update_my_branch(p_name text, p_google_place_id text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.current_app_role() is distinct from 'business_admin' or public.current_branch_id() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  p_name := btrim(coalesce(p_name, ''));
  p_google_place_id := btrim(coalesce(p_google_place_id, ''));
  if char_length(p_name) not between 1 and 120 then
    raise exception 'invalid name' using errcode = '22023';
  end if;
  if char_length(p_google_place_id) not between 1 and 300 then
    raise exception 'invalid place id' using errcode = '22023';
  end if;

  update public.branches set name = p_name, google_place_id = p_google_place_id
  where id = public.current_branch_id();
end $$;

revoke all on function public.update_my_branch(text, text) from public;
grant execute on function public.update_my_branch(text, text) to authenticated;
