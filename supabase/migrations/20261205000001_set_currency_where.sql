-- Supabase's API layer runs with safeupdate: every UPDATE/DELETE inside a function needs a WHERE.
-- The plan 24 set_currency had none, so Save on /admin/settings failed. Re-created with `where id`.
-- (id is the boolean singleton key.)
create or replace function public.set_currency(p_code text, p_symbol text) returns void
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
  update public.app_settings set currency_code = p_code, currency_symbol = p_symbol, updated_at = now() where id;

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
