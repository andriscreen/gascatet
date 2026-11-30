grant usage on schema public to authenticated;

grant select on table public.activities, public.activity_sessions to authenticated;
grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.activity_presets to authenticated;
