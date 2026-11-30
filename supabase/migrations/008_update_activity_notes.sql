create or replace function public.update_activity_notes(
  p_activity_id uuid,
  p_notes text,
  p_blocker_note text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  update public.activities
     set notes = coalesce(p_notes, ''),
         blocker_note = coalesce(p_blocker_note, '')
   where id = p_activity_id
     and user_id = v_user_id;

  if not found then
    raise exception 'Activity not found';
  end if;
end;
$$;

revoke all on function public.update_activity_notes(uuid, text, text) from public;
grant execute on function public.update_activity_notes(uuid, text, text) to authenticated;
