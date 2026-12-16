-- =====================================================================================
-- generate-review is public (slug only), so an unpaid branch could still spend AI credits
-- even though its feedback form is locked (plan 21). get_review_context now returns null
-- (generate-review answers 404 not_found) when the branch has no covering payment.
-- Same function as 20261121000001_ai_review.sql plus one predicate.
-- =====================================================================================

create or replace function public.get_review_context(p_slug text, p_keyword_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_branch_id uuid;
  v_ctx jsonb;
  v_ids uuid[];
  v_labels jsonb;
  v_found int;
begin
  select b.id, jsonb_build_object(
    'branch_id', b.id,
    'company_name', c.name,
    'branch_name', b.name,
    'category_name', k.name,
    'subcategory_name', s.name
  )
  into v_branch_id, v_ctx
  from public.branches b
  join public.companies c on c.id = b.company_id and c.is_active
  join public.subcategories s on s.id = c.subcategory_id and s.is_active
  join public.categories k on k.id = s.category_id and k.is_active
  where b.slug = p_slug and b.is_active and public.branch_is_paid(b.id);
  if not found then return null; end if;

  -- A null element stays in the list and is rejected below as an unknown keyword.
  select coalesce(array_agg(x.id order by x.pos), '{}') into v_ids
  from (
    select u.id, min(u.pos) as pos
    from unnest(coalesce(p_keyword_ids, '{}'::uuid[])) with ordinality as u(id, pos)
    group by u.id
  ) x;
  if cardinality(v_ids) > 10 then
    raise exception 'unknown keyword' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(w.label order by u.pos), '[]'::jsonb), count(*)
    into v_labels, v_found
  from unnest(v_ids) with ordinality as u(id, pos)
  join public.keywords w on w.id = u.id and w.is_active
  where exists (select 1 from public.effective_keyword_ids(v_branch_id) e where e.keyword_id = u.id);
  if v_found <> cardinality(v_ids) then
    raise exception 'unknown keyword' using errcode = '22023';
  end if;

  return v_ctx || jsonb_build_object('labels', v_labels);
end $$;
