alter table timetable_occurrences
  add column if not exists updated_at timestamptz not null default now();

create index if not exists timetable_occurrence_status_time_idx
  on timetable_occurrences(status, starts_at, ends_at);
