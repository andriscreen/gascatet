drop policy if exists activities_all_own on public.activities;
create policy activities_all_own
  on public.activities for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      preset_id is null
      or exists (
        select 1
          from public.activity_presets
         where id = preset_id
           and user_id = auth.uid()
      )
    )
  );

drop policy if exists sessions_all_own on public.activity_sessions;
create policy sessions_all_own
  on public.activity_sessions for all
  using (
    auth.uid() = user_id
    and exists (
      select 1
        from public.activities
       where id = activity_id
         and user_id = auth.uid()
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1
        from public.activities
       where id = activity_id
         and user_id = auth.uid()
    )
  );
