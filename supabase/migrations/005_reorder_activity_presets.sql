create or replace function public.reorder_activity_preset(
  p_preset_id uuid,
  p_direction text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_current_order integer;
  v_adjacent_id uuid;
  v_adjacent_order integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_direction not in ('up', 'down') then
    raise exception 'Direction must be up or down';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  select sort_order
    into v_current_order
    from public.activity_presets
   where id = p_preset_id
     and user_id = v_user_id
     and is_active
   for update;

  if not found then
    raise exception 'Preset was not found';
  end if;

  if p_direction = 'up' then
    select id, sort_order
      into v_adjacent_id, v_adjacent_order
      from public.activity_presets
     where user_id = v_user_id
       and is_active
       and sort_order < v_current_order
     order by sort_order desc, created_at desc
     limit 1
     for update;
  else
    select id, sort_order
      into v_adjacent_id, v_adjacent_order
      from public.activity_presets
     where user_id = v_user_id
       and is_active
       and sort_order > v_current_order
     order by sort_order asc, created_at asc
     limit 1
     for update;
  end if;

  if v_adjacent_id is not null then
    update public.activity_presets
       set sort_order = v_current_order
     where id = v_adjacent_id
       and user_id = v_user_id;

    update public.activity_presets
       set sort_order = v_adjacent_order
     where id = p_preset_id
       and user_id = v_user_id;
  end if;
end;
$$;

revoke all on function public.reorder_activity_preset(uuid, text) from public;
grant execute on function public.reorder_activity_preset(uuid, text) to authenticated;
