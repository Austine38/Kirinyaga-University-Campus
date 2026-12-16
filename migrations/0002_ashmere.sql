create table if not exists institutions (
  id text primary key,
  name text not null,
  code text not null unique,
  configuration jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists account_roles (
  user_id text primary key,
  role text not null check (role in ('student','lecturer','registry','administrator')),
  institution_id text references institutions(id) on delete cascade,
  identity_id text,
  updated_at timestamptz not null default now()
);

create table if not exists academic_periods (
  id text primary key,
  institution_id text not null references institutions(id) on delete cascade,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  status text not null default 'active',
  constraint academic_period_order check (ends_on >= starts_on)
);

create table if not exists faculties (
  id text primary key,
  institution_id text not null references institutions(id) on delete cascade,
  name text not null,
  code text not null
);

create table if not exists departments (
  id text primary key,
  faculty_id text not null references faculties(id) on delete cascade,
  name text not null,
  code text not null
);

create table if not exists programmes (
  id text primary key,
  department_id text not null references departments(id) on delete cascade,
  name text not null,
  code text not null
);

create table if not exists cohorts (
  id text primary key,
  programme_id text not null references programmes(id) on delete cascade,
  name text not null,
  code text not null,
  unique(programme_id, code)
);

create table if not exists courses (
  id text primary key,
  department_id text not null references departments(id) on delete cascade,
  code text not null unique,
  title text not null,
  academic_period_id text references academic_periods(id),
  lecturer_id text
);

create table if not exists lecturers (
  id text primary key,
  institution_id text not null references institutions(id) on delete cascade,
  user_id text unique,
  department_id text references departments(id),
  name text not null,
  staff_code text not null unique,
  status text not null default 'active'
);

create table if not exists students (
  id text primary key,
  institution_id text not null references institutions(id) on delete cascade,
  user_id text unique,
  cohort_id text references cohorts(id),
  name text not null,
  student_code text not null unique,
  status text not null default 'active'
);

create table if not exists enrolments (
  student_id text not null references students(id) on delete cascade,
  course_id text not null references courses(id) on delete cascade,
  enrolled_on date not null default current_date,
  primary key (student_id, course_id)
);

create table if not exists buildings (
  id text primary key,
  institution_id text not null references institutions(id) on delete cascade,
  name text not null,
  code text not null unique
);

create table if not exists rooms (
  id text primary key,
  building_id text not null references buildings(id) on delete cascade,
  name text not null,
  code text not null unique,
  room_type text not null,
  capacity integer not null check (capacity >= 0),
  equipment jsonb not null default '[]'::jsonb,
  availability jsonb not null default '{}'::jsonb
);

create table if not exists timetable_occurrences (
  id text primary key,
  institution_id text not null references institutions(id) on delete cascade,
  course_id text not null references courses(id),
  cohort_id text references cohorts(id),
  lecturer_id text references lecturers(id),
  room_id text references rooms(id),
  occurrence_date date not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'scheduled',
  recurrence_rule text,
  updated_at timestamptz not null default now(),
  constraint timetable_order check (ends_at > starts_at)
);

create index if not exists timetable_room_time_idx
  on timetable_occurrences(room_id, occurrence_date, starts_at, ends_at);
create index if not exists timetable_lecturer_time_idx
  on timetable_occurrences(lecturer_id, occurrence_date, starts_at, ends_at);

create table if not exists attendance_sessions (
  id text primary key,
  occurrence_id text not null references timetable_occurrences(id) on delete cascade,
  lecturer_id text not null references lecturers(id),
  room_id text not null references rooms(id),
  opened_at timestamptz not null,
  closed_at timestamptz,
  status text not null default 'open'
);

create table if not exists qr_credentials (
  id text primary key,
  attendance_session_id text not null references attendance_sessions(id) on delete cascade,
  credential_hash text not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  revoked_at timestamptz,
  purpose text not null check (purpose in ('lectern','student')),
  student_id text references students(id)
);

create index if not exists qr_expiry_idx on qr_credentials(expires_at);

create table if not exists attendance_records (
  id text primary key,
  occurrence_id text not null references timetable_occurrences(id),
  attendance_session_id text references attendance_sessions(id),
  student_id text not null references students(id),
  lecturer_id text not null references lecturers(id),
  room_id text not null references rooms(id),
  academic_date date not null,
  checked_at timestamptz not null,
  status text not null check (status in ('present','late','absent','excused')),
  auth_method text not null,
  verification_result text not null,
  record_source text not null,
  corrected_by text,
  correction_reason text,
  corrected_at timestamptz,
  unique(occurrence_id, student_id)
);

create table if not exists occupancy_readings (
  id text primary key,
  room_id text not null references rooms(id) on delete cascade,
  occupants integer not null check (occupants >= 0),
  source_type text not null check (source_type in ('simulated','manual','sensor','integration')),
  device_id text,
  recorded_at timestamptz not null,
  valid boolean not null default true,
  synchronisation_status text not null default 'synchronised'
);

create index if not exists occupancy_room_time_idx on occupancy_readings(room_id, recorded_at desc);

create table if not exists sensors (
  id text primary key,
  room_id text references rooms(id) on delete set null,
  external_device_id text not null unique,
  authentication_key_hash text,
  status text not null default 'offline',
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists app_signing_keys (
  id text primary key,
  public_key_pem text not null,
  private_key_pem text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists digital_signatures (
  id text primary key,
  signer_user_id text not null,
  signed_record_type text not null,
  signed_record_id text not null,
  payload_hash text not null,
  signature_base64 text not null,
  signing_key_id text not null references app_signing_keys(id),
  signed_at timestamptz not null default now(),
  revoked_at timestamptz,
  revocation_reason text
);

create index if not exists digital_signatures_record_idx
  on digital_signatures(signed_record_type, signed_record_id);

create table if not exists audit_events (
  id text primary key,
  actor_user_id text,
  action text not null,
  target_type text not null,
  target_id text,
  operation_context jsonb not null default '{}'::jsonb,
  outcome text not null check (outcome in ('success','failure')),
  created_at timestamptz not null default now()
);

create index if not exists audit_events_created_idx on audit_events(created_at desc);

insert into institutions (id, name, code)
values ('inst-kyu', 'Kirinyaga University', 'KYU')
on conflict (id) do nothing;

insert into academic_periods (id, institution_id, name, starts_on, ends_on)
values ('period-2026', 'inst-kyu', '2026/27 Academic Year', '2026-09-01', '2027-06-30')
on conflict (id) do nothing;

insert into faculties (id, institution_id, name, code)
values ('faculty-computing', 'inst-kyu', 'Faculty of Computing', 'FC')
on conflict (id) do nothing;

insert into departments (id, faculty_id, name, code)
values ('dept-computing', 'faculty-computing', 'Computing and Information Science', 'CIS')
on conflict (id) do nothing;

insert into programmes (id, department_id, name, code)
values ('prog-bsc-cs', 'dept-computing', 'BSc Computer Science', 'CS')
on conflict (id) do nothing;

insert into cohorts (id, programme_id, name, code)
values ('cohort-cs2', 'prog-bsc-cs', 'Computer Science Year 2', 'CS2')
on conflict (id) do nothing;

insert into lecturers (id, institution_id, department_id, name, staff_code)
values
  ('lecturer-1', 'inst-kyu', 'dept-computing', 'Dr Imani Okonkwo', 'KYU-L-001'),
  ('lecturer-2', 'inst-kyu', 'dept-computing', 'Dr Jonah Ellison', 'KYU-L-002')
on conflict (id) do nothing;

insert into students (id, institution_id, cohort_id, name, student_code)
values
  ('student-1', 'inst-kyu', 'cohort-cs2', 'Amira Hassan', 'KYU-20441'),
  ('student-2', 'inst-kyu', 'cohort-cs2', 'Leo Park', 'KYU-20458')
on conflict (id) do nothing;

insert into courses (id, department_id, code, title, academic_period_id, lecturer_id)
values
  ('course-algorithms', 'dept-computing', 'CS210', 'Algorithms', 'period-2026', 'lecturer-1'),
  ('course-systems', 'dept-computing', 'CS240', 'Computer Systems', 'period-2026', 'lecturer-2')
on conflict (id) do nothing;

insert into enrolments (student_id, course_id)
values
  ('student-1', 'course-algorithms'),
  ('student-1', 'course-systems'),
  ('student-2', 'course-algorithms'),
  ('student-2', 'course-systems')
on conflict do nothing;

insert into buildings (id, institution_id, name, code)
values ('building-north', 'inst-kyu', 'North Wing', 'NW')
on conflict (id) do nothing;

insert into rooms (id, building_id, name, code, room_type, capacity, equipment)
values
  ('room-nw101', 'building-north', 'Lecture Theatre 101', 'NW-101', 'lecture_hall', 140,
   '["projector","microphone","camera"]'::jsonb),
  ('room-nw102', 'building-north', 'Systems Laboratory', 'NW-102', 'laboratory', 32,
   '["projector","workstations","network"]'::jsonb)
on conflict (id) do nothing;

insert into timetable_occurrences
  (id, institution_id, course_id, cohort_id, lecturer_id, room_id, occurrence_date, starts_at, ends_at)
values
  ('occ-algorithms-2026-12-08', 'inst-kyu', 'course-algorithms', 'cohort-cs2',
   'lecturer-1', 'room-nw101', '2026-12-08',
   '2026-12-08 09:00:00+00', '2026-12-08 10:30:00+00'),
  ('occ-systems-2026-12-08', 'inst-kyu', 'course-systems', 'cohort-cs2',
   'lecturer-2', 'room-nw102', '2026-12-08',
   '2026-12-08 13:00:00+00', '2026-12-08 14:30:00+00')
on conflict (id) do nothing;
