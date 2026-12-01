alter table public.profiles
  add column scheduled_work_minutes integer not null default 480
    check (scheduled_work_minutes between 60 and 960),
  add column scheduled_break_minutes integer not null default 60
    check (scheduled_break_minutes between 0 and 240),
  add column work_days smallint[] not null default array[1, 2, 3, 4, 5]::smallint[]
    check (
      cardinality(work_days) between 1 and 7
      and work_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
    );
