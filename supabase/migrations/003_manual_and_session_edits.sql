create or replace function public.add_manual_activity(
  p_title text,
  p_category public.activity_category,
  p_target_area text,
  p_started_at timestamptz,
  p_ended_at timestamptz,
  p_quantity integer default null,
  p_unit text default 'paket',
  p_notes text default '',
  p_blocker_note text default '',
  p_activity_date date default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_activity_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if nullif(btrim(p_title), '') is null then
    raise exception 'Activity title is required';
  end if;

  if p_started_at is null or p_ended_at is null or p_ended_at <= p_started_at then
    raise exception 'End time must be after start time';
  end if;

  if p_quantity is not null and p_quantity < 0 then
    raise exception 'Quantity cannot be negative';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  if exists (
    select 1
      from public.activity_sessions
     where user_id = v_user_id
       and tstzrange(started_at, coalesce(ended_at, 'infinity'::timestamptz), '[)')
           && tstzrange(p_started_at, p_ended_at, '[)')
  ) then
    raise exception 'Manual activity overlaps an existing session';
  end if;

  insert into public.activities (
    user_id,
    title,
    category,
    target_area,
    quantity,
    unit,
    status,
    notes,
    blocker_note,
    activity_date,
    started_at,
    completed_at
  )
  values (
    v_user_id,
    btrim(p_title),
    p_category,
    coalesce(nullif(btrim(p_target_area), ''), 'Gudang'),
    p_quantity,
    coalesce(nullif(btrim(p_unit), ''), 'paket'),
    'done',
    coalesce(p_notes, ''),
    coalesce(p_blocker_note, ''),
    coalesce(p_activity_date, (p_started_at at time zone current_setting('TIMEZONE'))::date),
    p_started_at,
    p_ended_at
  )
  returning id into v_activity_id;

  insert into public.activity_sessions (
    activity_id,
    user_id,
    started_at,
    ended_at,
    session_note
  )
  values (
    v_activity_id,
    v_user_id,
    p_started_at,
    p_ended_at,
    coalesce(p_notes, '')
  );

  return v_activity_id;
end;
$$;

create or replace function public.update_activity_session_time(
  p_session_id uuid,
  p_started_at timestamptz,
  p_ended_at timestamptz,
  p_activity_date date default null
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

  if p_started_at is null or p_ended_at is null or p_ended_at <= p_started_at then
    raise exception 'End time must be after start time';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  if not exists (
    select 1
      from public.activity_sessions
     where id = p_session_id
       and user_id = v_user_id
       and ended_at is not null
  ) then
    raise exception 'Completed session was not found';
  end if;

  if exists (
    select 1
      from public.activity_sessions
     where user_id = v_user_id
       and id <> p_session_id
       and tstzrange(started_at, coalesce(ended_at, 'infinity'::timestamptz), '[)')
           && tstzrange(p_started_at, p_ended_at, '[)')
  ) then
    raise exception 'Session time overlaps another activity';
  end if;

  update public.activity_sessions
     set started_at = p_started_at,
         ended_at = p_ended_at
   where id = p_session_id
     and user_id = v_user_id;

  update public.activities
     set activity_date = coalesce(
       p_activity_date,
       (p_started_at at time zone current_setting('TIMEZONE'))::date
     )
   where id = (
     select activity_id
       from public.activity_sessions
      where id = p_session_id
        and user_id = v_user_id
   );
end;
$$;

revoke all on function public.add_manual_activity(text, public.activity_category, text, timestamptz, timestamptz, integer, text, text, text, date) from public;
revoke all on function public.update_activity_session_time(uuid, timestamptz, timestamptz, date) from public;

grant execute on function public.add_manual_activity(text, public.activity_category, text, timestamptz, timestamptz, integer, text, text, text, date) to authenticated;
grant execute on function public.update_activity_session_time(uuid, timestamptz, timestamptz, date) to authenticated;
