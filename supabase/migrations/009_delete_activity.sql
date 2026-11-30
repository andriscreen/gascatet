create or replace function public.delete_activity(p_activity_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  delete from public.activities
   where id = p_activity_id
     and user_id = v_user_id;

  if not found then
    raise exception 'Activity not found';
  end if;
end;
$$;

revoke all on function public.delete_activity(uuid) from public, anon;
grant execute on function public.delete_activity(uuid) to authenticated;
