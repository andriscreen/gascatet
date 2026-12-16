-- ============================================================================
-- GasCatet - Riwayat jadwal kerja (effective-dated) & pengecualian hari
-- ============================================================================
-- Tujuan:
-- 1. Perubahan jadwal kerja hanya berlaku mulai tanggal efektif yang dipilih.
--    Laporan periode sebelumnya tetap memakai jadwal yang berlaku saat itu.
-- 2. Cuti, libur, atau jam kerja khusus (mis. Sabtu lebih pendek) dicatat per
--    tanggal sehingga target jam kerja & jumlah hari kerja pada rekap ikut
--    menyesuaikan.

-- 1. Tabel periode jadwal kerja
create table if not exists public.work_schedule_periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  effective_from date not null,
  scheduled_work_minutes integer not null
    check (scheduled_work_minutes between 60 and 960),
  scheduled_break_minutes integer not null default 60
    check (scheduled_break_minutes between 0 and 240),
  work_days smallint[] not null default array[1, 2, 3, 4, 5]::smallint[]
    check (
      cardinality(work_days) between 1 and 7
      and work_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
    ),
  weekday_work_minutes integer[] not null
    default array[0, 480, 480, 480, 480, 480, 0]::integer[]
    check (cardinality(weekday_work_minutes) = 7),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, effective_from)
);

create index if not exists idx_work_schedule_periods_user_date
  on public.work_schedule_periods(user_id, effective_from desc);

drop trigger if exists trg_work_schedule_periods_updated_at on public.work_schedule_periods;
create trigger trg_work_schedule_periods_updated_at
before update on public.work_schedule_periods
for each row execute function public.set_updated_at();

-- 2. Tabel pengecualian per tanggal (cuti, libur, jam khusus)
create table if not exists public.work_schedule_exceptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  exception_date date not null,
  kind text not null check (kind in ('leave', 'holiday', 'custom')),
  scheduled_work_minutes integer not null default 0
    check (scheduled_work_minutes between 0 and 960),
  scheduled_break_minutes integer not null default 0
    check (scheduled_break_minutes between 0 and 240),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, exception_date),
  check (kind = 'custom' or scheduled_work_minutes = 0)
);

create index if not exists idx_work_schedule_exceptions_user_date
  on public.work_schedule_exceptions(user_id, exception_date desc);

drop trigger if exists trg_work_schedule_exceptions_updated_at on public.work_schedule_exceptions;
create trigger trg_work_schedule_exceptions_updated_at
before update on public.work_schedule_exceptions
for each row execute function public.set_updated_at();

-- 3. Backfill jadwal lama sebagai periode awal agar laporan historis tetap sama
insert into public.work_schedule_periods (
  user_id,
  effective_from,
  scheduled_work_minutes,
  scheduled_break_minutes,
  work_days,
  weekday_work_minutes
)
select
  id,
  '1970-01-01'::date,
  scheduled_work_minutes,
  scheduled_break_minutes,
  work_days,
  array(
    select case when d = any(work_days) then scheduled_work_minutes else 0 end
      from generate_series(0, 6) as d
     order by d
  )
from public.profiles
on conflict (user_id, effective_from) do nothing;

-- 4. User baru otomatis punya periode jadwal awal
create or replace function public.seed_initial_work_schedule_period()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.work_schedule_periods (
    user_id,
    effective_from,
    scheduled_work_minutes,
    scheduled_break_minutes,
    work_days,
    weekday_work_minutes
  )
  values (
    new.id,
    '1970-01-01'::date,
    new.scheduled_work_minutes,
    new.scheduled_break_minutes,
    new.work_days,
    array(
      select case when d = any(new.work_days) then new.scheduled_work_minutes else 0 end
        from generate_series(0, 6) as d
       order by d
    )
  )
  on conflict (user_id, effective_from) do nothing;

  return new;
end;
$$;

drop trigger if exists trg_seed_initial_work_schedule_period on public.profiles;
create trigger trg_seed_initial_work_schedule_period
after insert on public.profiles
for each row execute function public.seed_initial_work_schedule_period();

-- 5. RPC simpan jadwal berlaku mulai tanggal tertentu
create or replace function public.save_work_schedule(
  p_effective_from date,
  p_scheduled_break_minutes integer,
  p_weekday_minutes integer[]
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_work_days smallint[];
  v_scheduled_work_minutes integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_effective_from is null then
    raise exception 'Tanggal berlaku wajib diisi';
  end if;

  if p_scheduled_break_minutes is null
     or p_scheduled_break_minutes < 0
     or p_scheduled_break_minutes > 240 then
    raise exception 'Istirahat terjadwal harus antara 0 dan 240 menit';
  end if;

  if p_weekday_minutes is null or cardinality(p_weekday_minutes) <> 7 then
    raise exception 'Jadwal per hari tidak valid';
  end if;

  if exists (
    select 1
      from unnest(p_weekday_minutes) as minutes
     where minutes is null
        or minutes < 0
        or minutes > 960
        or (minutes > 0 and minutes < 60)
  ) then
    raise exception 'Jam kerja per hari harus antara 1 dan 16 jam, atau 0 untuk hari libur';
  end if;

  select
    array_agg(d::smallint order by d),
    max(p_weekday_minutes[d + 1])
    into v_work_days, v_scheduled_work_minutes
    from generate_series(0, 6) as d
   where p_weekday_minutes[d + 1] > 0;

  if v_scheduled_work_minutes is null then
    raise exception 'Pilih minimal satu hari kerja';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  insert into public.work_schedule_periods (
    user_id,
    effective_from,
    scheduled_work_minutes,
    scheduled_break_minutes,
    work_days,
    weekday_work_minutes
  )
  values (
    v_user_id,
    p_effective_from,
    v_scheduled_work_minutes,
    p_scheduled_break_minutes,
    v_work_days,
    p_weekday_minutes
  )
  on conflict (user_id, effective_from) do update
    set scheduled_work_minutes = excluded.scheduled_work_minutes,
        scheduled_break_minutes = excluded.scheduled_break_minutes,
        work_days = excluded.work_days,
        weekday_work_minutes = excluded.weekday_work_minutes,
        updated_at = now();

  update public.profiles
     set scheduled_work_minutes = v_scheduled_work_minutes,
         scheduled_break_minutes = p_scheduled_break_minutes,
         work_days = v_work_days
   where id = v_user_id;
end;
$$;

-- 6. RPC hapus periode jadwal (kecuali periode paling awal)
create or replace function public.delete_work_schedule_period(p_period_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_effective_from date;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  select effective_from
    into v_effective_from
    from public.work_schedule_periods
   where id = p_period_id
     and user_id = v_user_id
   for update;

  if not found then
    raise exception 'Periode jadwal tidak ditemukan';
  end if;

  if exists (
    select 1
      from public.work_schedule_periods
     where user_id = v_user_id
       and effective_from < v_effective_from
  ) then
    delete from public.work_schedule_periods
     where id = p_period_id
       and user_id = v_user_id;
    return;
  end if;

  raise exception 'Periode jadwal paling awal tidak dapat dihapus';
end;
$$;

-- 7. RLS & hak akses
alter table public.work_schedule_periods enable row level security;
alter table public.work_schedule_exceptions enable row level security;

drop policy if exists work_schedule_periods_all_own on public.work_schedule_periods;
create policy work_schedule_periods_all_own
  on public.work_schedule_periods for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists work_schedule_exceptions_all_own on public.work_schedule_exceptions;
create policy work_schedule_exceptions_all_own
  on public.work_schedule_exceptions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete
  on table public.work_schedule_periods, public.work_schedule_exceptions
  to authenticated;

revoke all on function public.save_work_schedule(date, integer, integer[]) from public;
revoke all on function public.delete_work_schedule_period(uuid) from public;
grant execute on function public.save_work_schedule(date, integer, integer[]) to authenticated;
grant execute on function public.delete_work_schedule_period(uuid) to authenticated;
