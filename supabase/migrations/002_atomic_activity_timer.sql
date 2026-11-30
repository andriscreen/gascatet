create or replace function public.set_activity_session_duration()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.ended_at is null then
    new.duration_seconds := 0;
  else
    new.duration_seconds := greatest(
      0,
      extract(epoch from (new.ended_at - new.started_at))::int
    );
  end if;

  return new;
end;
$$;

create or replace function public.sync_activity_duration_after_session()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_activity_id uuid;
  v_user_id uuid;
begin
  if tg_op = 'DELETE' then
    v_activity_id := old.activity_id;
    v_user_id := old.user_id;
  else
    v_activity_id := new.activity_id;
    v_user_id := new.user_id;
  end if;

  update public.activities
     set total_duration_seconds = (
       select coalesce(sum(duration_seconds), 0)::int
         from public.activity_sessions
        where activity_id = v_activity_id
          and user_id = v_user_id
          and ended_at is not null
     )
   where id = v_activity_id
     and user_id = v_user_id;

  return null;
end;
$$;

drop trigger if exists trg_sync_session_duration on public.activity_sessions;

create trigger trg_set_activity_session_duration
before insert or update on public.activity_sessions
for each row execute function public.set_activity_session_duration();

create trigger trg_sync_activity_duration_after_session
after insert or update or delete on public.activity_sessions
for each row execute function public.sync_activity_duration_after_session();

create or replace function public.start_activity(
  p_title text,
  p_category public.activity_category,
  p_target_area text,
  p_quantity integer default null,
  p_unit text default 'paket',
  p_preset_id uuid default null,
  p_activity_date date default current_date
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_activity_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if nullif(btrim(p_title), '') is null then
    raise exception 'Activity title is required';
  end if;

  if p_quantity is not null and p_quantity < 0 then
    raise exception 'Quantity cannot be negative';
  end if;

  if p_preset_id is not null and not exists (
    select 1
      from public.activity_presets
     where id = p_preset_id
       and user_id = v_user_id
       and is_active
  ) then
    raise exception 'Preset was not found';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  update public.activity_sessions
     set ended_at = greatest(started_at, v_now)
   where user_id = v_user_id
     and ended_at is null;

  update public.activities
     set status = 'on_hold'
   where user_id = v_user_id
     and status = 'in_progress';

  insert into public.activities (
    user_id,
    preset_id,
    title,
    category,
    target_area,
    quantity,
    unit,
    status,
    activity_date
  )
  values (
    v_user_id,
    p_preset_id,
    btrim(p_title),
    p_category,
    coalesce(nullif(btrim(p_target_area), ''), 'Gudang'),
    p_quantity,
    coalesce(nullif(btrim(p_unit), ''), 'paket'),
    'in_progress',
    coalesce(p_activity_date, current_date)
  )
  returning id into v_activity_id;

  insert into public.activity_sessions (activity_id, user_id, started_at)
  values (v_activity_id, v_user_id, v_now);

  return v_activity_id;
end;
$$;

create or replace function public.resume_activity(p_activity_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_status public.activity_status;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  select status
    into v_status
    from public.activities
   where id = p_activity_id
     and user_id = v_user_id
   for update;

  if not found or v_status = 'done' then
    raise exception 'Activity cannot be resumed';
  end if;

  update public.activity_sessions
     set ended_at = greatest(started_at, v_now)
   where user_id = v_user_id
     and ended_at is null;

  update public.activities
     set status = 'on_hold'
   where user_id = v_user_id
     and status = 'in_progress'
     and id <> p_activity_id;

  update public.activities
     set status = 'in_progress'
   where id = p_activity_id
     and user_id = v_user_id;

  insert into public.activity_sessions (activity_id, user_id, started_at)
  values (p_activity_id, v_user_id, v_now);
end;
$$;

create or replace function public.pause_activity(p_activity_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  update public.activity_sessions
     set ended_at = greatest(started_at, v_now)
   where activity_id = p_activity_id
     and user_id = v_user_id
     and ended_at is null;

  update public.activities
     set status = 'on_hold'
   where id = p_activity_id
     and user_id = v_user_id
     and status = 'in_progress';

  if not found then
    raise exception 'Activity is not running';
  end if;
end;
$$;

create or replace function public.complete_activity(
  p_activity_id uuid,
  p_quantity integer default null,
  p_unit text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_quantity is not null and p_quantity < 0 then
    raise exception 'Quantity cannot be negative';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  update public.activity_sessions
     set ended_at = greatest(started_at, v_now)
   where activity_id = p_activity_id
     and user_id = v_user_id
     and ended_at is null;

  update public.activities
     set status = 'done',
         completed_at = v_now,
         quantity = coalesce(p_quantity, quantity),
         unit = coalesce(nullif(btrim(p_unit), ''), unit)
   where id = p_activity_id
     and user_id = v_user_id
     and status <> 'done';

  if not found then
    raise exception 'Activity was not found or is already complete';
  end if;
end;
$$;

revoke all on function public.start_activity(text, public.activity_category, text, integer, text, uuid, date) from public;
revoke all on function public.resume_activity(uuid) from public;
revoke all on function public.pause_activity(uuid) from public;
revoke all on function public.complete_activity(uuid, integer, text) from public;

grant execute on function public.start_activity(text, public.activity_category, text, integer, text, uuid, date) to authenticated;
grant execute on function public.resume_activity(uuid) to authenticated;
grant execute on function public.pause_activity(uuid) to authenticated;
grant execute on function public.complete_activity(uuid, integer, text) to authenticated;
