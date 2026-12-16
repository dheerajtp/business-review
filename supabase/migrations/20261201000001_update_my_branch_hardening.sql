-- =====================================================================================
-- Hardens update_my_branch (plan 20). The branch name flows into the AI review prompt,
-- so control characters (newlines, tabs) are rejected. The update also requires the
-- branch to belong to the caller's company, and a zero-row update is an error instead
-- of a silent success. Same signature and grants as before.
-- =====================================================================================

create or replace function public.update_my_branch(p_name text, p_google_place_id text) returns void
language plpgsql security definer set search_path = public as $$
declare v_rows int;
begin
  if public.current_app_role() is distinct from 'business_admin' or public.current_branch_id() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  p_name := btrim(coalesce(p_name, ''));
  p_google_place_id := btrim(coalesce(p_google_place_id, ''));
  if char_length(p_name) not between 1 and 120 or p_name ~ '[[:cntrl:]]' then
    raise exception 'invalid name' using errcode = '22023';
  end if;
  if char_length(p_google_place_id) not between 1 and 300 or p_google_place_id ~ '[[:cntrl:]]' then
    raise exception 'invalid place id' using errcode = '22023';
  end if;

  update public.branches set name = p_name, google_place_id = p_google_place_id
  where id = public.current_branch_id() and company_id = public.current_company_id();
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end $$;
