-- ============================================================================
-- GasCatet - Supabase PostgreSQL Schema & RLS
-- ============================================================================

-- 1. Extensions
create extension if not exists "pgcrypto";

-- 2. Custom Types / Enums
do $$ begin
  create type activity_status as enum ('in_progress', 'on_hold', 'done');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type activity_category as enum (
    'APD',
    'ATK',
    'Consumables',
    'Penerimaan Barang',
    'Distribusi',
    'Stock Opname',
    'Lainnya'
  );
exception
  when duplicate_object then null;
end $$;

-- 3. Helper function for updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 4. Profiles Table
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role_title text not null default 'Production Support',
  work_area text not null default 'Area Produksi',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

-- 5. Activity Presets Table (Quick Access 1-Tap)
create table if not exists public.activity_presets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category activity_category not null default 'Lainnya',
  default_area text not null default 'Line Produksi',
  default_unit text not null default 'paket',
  icon text not null default 'Package',
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_presets_user_order
  on public.activity_presets(user_id, sort_order);

create trigger trg_presets_updated_at
before update on public.activity_presets
for each row execute function public.set_updated_at();

-- 6. Activities Table
-- Catatan: total durasi tersimpan di `total_duration_seconds` agar query rekap/dashboard cepat,
-- sementara detail rentang jam tiap blok kerja disimpan di `activity_sessions`.
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  preset_id uuid references public.activity_presets(id) on delete set null,
  title text not null,
  category activity_category not null default 'Lainnya',
  target_area text not null default 'Line Produksi',
  quantity int check (quantity is null or quantity >= 0),
  unit text not null default 'paket',
  status activity_status not null default 'in_progress',
  notes text not null default '',
  blocker_note text not null default '',
  total_duration_seconds int not null default 0 check (total_duration_seconds >= 0),
  activity_date date not null default (current_date),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_activities_user_date
  on public.activities(user_id, activity_date desc, created_at desc);

create index if not exists idx_activities_user_status
  on public.activities(user_id, status);

create trigger trg_activities_updated_at
before update on public.activities
for each row execute function public.set_updated_at();

-- 7. Activity Sessions Table (Riwayat Rentang Jam Kerja Per Sesi)
-- Contoh:
-- Sesi 1: 08:00 -> 08:22 (1320 detik)
-- Sesi 2: 08:29 -> 09:00 (1860 detik)
create table if not exists public.activity_sessions (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  duration_seconds int not null default 0 check (duration_seconds >= 0),
  session_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_session_time_order check (ended_at is null or ended_at >= started_at)
);

create index if not exists idx_sessions_activity_started
  on public.activity_sessions(activity_id, started_at asc);

create index if not exists idx_sessions_user_started
  on public.activity_sessions(user_id, started_at desc);

-- Hanya boleh ada 1 sesi aktif (ended_at IS NULL) per user pada satu waktu
create unique index if not exists uq_one_open_session_per_user
  on public.activity_sessions(user_id)
  where ended_at is null;

create trigger trg_sessions_updated_at
before update on public.activity_sessions
for each row execute function public.set_updated_at();

-- 8. Function & Trigger: Hitung durasi sesi & sinkronkan total durasi ke `activities`
create or replace function public.sync_session_and_activity_duration()
returns trigger
language plpgsql
as $$
declare
  v_activity_id uuid;
  v_total_seconds int;
begin
  -- Hitung duration_seconds otomatis saat ended_at terisi atau waktu diubah
  if tg_op in ('INSERT', 'UPDATE') then
    if new.ended_at is not null then
      new.duration_seconds := greatest(
        0,
        extract(epoch from (new.ended_at - new.started_at))::int
      );
    else
      new.duration_seconds := 0;
    end if;
  end if;

  v_activity_id := coalesce(new.activity_id, old.activity_id);

  -- Hitung ulang akumulasi seluruh sesi yang sudah selesai pada activity terkait
  select coalesce(sum(duration_seconds), 0)::int
    into v_total_seconds
    from public.activity_sessions
   where activity_id = v_activity_id
     and ended_at is not null;

  update public.activities
     set total_duration_seconds = v_total_seconds
   where id = v_activity_id;

  return new;
end;
$$;

drop trigger if exists trg_sync_session_duration on public.activity_sessions;
create trigger trg_sync_session_duration
before insert or update or delete on public.activity_sessions
for each row execute function public.sync_session_and_activity_duration();

-- 9. RPC / Helper Function: Auto-close sesi aktif sebelum mulai/lanjut aktivitas baru
-- Memastikan saat user pindah ke aktivitas lain (misal dari Packing APD ke Terima Barang),
-- sesi aktif sebelumnya otomatis ditutup dengan `ended_at` dan status aktivitasnya jadi `on_hold`.
create or replace function public.close_running_sessions_for_user(
  p_user_id uuid,
  p_end_time timestamptz default now()
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_running_activity_ids uuid[];
begin
  if auth.uid() is distinct from p_user_id then
    raise exception 'Unauthorized';
  end if;

  -- Ambil daftar activity_id yang punya sesi terbuka
  select coalesce(array_agg(distinct activity_id), '{}')
    into v_running_activity_ids
    from public.activity_sessions
   where user_id = p_user_id
     and ended_at is null;

  if array_length(v_running_activity_ids, 1) is null then
    return;
  end if;

  -- Tutup semua sesi aktif user
  update public.activity_sessions
     set ended_at = greatest(started_at, p_end_time)
   where user_id = p_user_id
     and ended_at is null;

  -- Ubah status aktivitas yang masih in_progress menjadi on_hold
  update public.activities
     set status = 'on_hold'
   where user_id = p_user_id
     and id = any(v_running_activity_ids)
     and status = 'in_progress';
end;
$$;

-- 10. Seed Default Presets & Profile saat User Baru Daftar
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;

  insert into public.activity_presets (user_id, title, category, default_area, default_unit, icon, sort_order)
  values
    (new.id, 'Penyiapan & Packing APD', 'APD', 'Line Produksi', 'paket', 'ShieldCheck', 1),
    (new.id, 'Penyiapan & Packing ATK', 'ATK', 'Office & Produksi', 'set', 'PenTool', 2),
    (new.id, 'Penerimaan Barang Kedatangan', 'Penerimaan Barang', 'Gudang', 'box', 'Truck', 3),
    (new.id, 'Distribusi ke Area Produksi', 'Distribusi', 'Line Produksi', 'box', 'Send', 4),
    (new.id, 'Cek Stok / Stock Opname', 'Stock Opname', 'Gudang', 'item', 'ClipboardCheck', 5);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- 11. Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.activity_presets enable row level security;
alter table public.activities enable row level security;
alter table public.activity_sessions enable row level security;

-- Profiles policies
create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Presets policies
create policy "presets_all_own"
  on public.activity_presets for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Activities policies
create policy "activities_all_own"
  on public.activities for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Activity sessions policies
create policy "sessions_all_own"
  on public.activity_sessions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 12. Enable Realtime
alter publication supabase_realtime add table public.activities;
alter publication supabase_realtime add table public.activity_sessions;