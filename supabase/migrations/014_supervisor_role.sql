-- ============================================================================
-- GasCatet - Role Supervisor (SPV) & Dashboard Pemantauan Real-Time
-- ============================================================================

-- 1. Role aplikasi pada profil
alter table public.profiles
  add column if not exists role text not null default 'user';

alter table public.profiles
  drop constraint if exists chk_profiles_role;

alter table public.profiles
  add constraint chk_profiles_role
  check (role in ('user', 'spv'));

-- Akun lama yang jabatannya menunjukkan supervisor otomatis jadi SPV.
update public.profiles
   set role = 'spv'
 where lower(coalesce(trim(role_title), '')) in ('spv', 'supervisor', 'supervisor lapangan', 'supervisor lapangan');

-- 2. Helper role tanpa rekursi RLS pada tabel profiles
create or replace function public.is_supervisor()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.profiles
     where id = auth.uid()
       and role = 'spv'
  );
$$;

-- 3. RLS: SPV boleh membaca semua profil, aktivitas, dan sesi
drop policy if exists profiles_supervisors_select on public.profiles;
create policy profiles_supervisors_select
  on public.profiles for select
  using (public.is_supervisor());

drop policy if exists activities_supervisors_select on public.activities;
create policy activities_supervisors_select
  on public.activities for select
  using (public.is_supervisor());

drop policy if exists sessions_supervisors_select on public.activity_sessions;
create policy sessions_supervisors_select
  on public.activity_sessions for select
  using (public.is_supervisor());

-- 4. Tabel realtime baru untuk dashboard SPV
-- Aktivitas dan sesi tetap realtime, tidak perlu tabel baru.

grant execute on function public.is_supervisor() to authenticated;
