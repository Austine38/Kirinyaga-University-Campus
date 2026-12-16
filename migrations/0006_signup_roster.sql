-- Email addresses on the campus directory are the pre-approved signup roster.
alter table students add column if not exists email text;
alter table lecturers add column if not exists email text;

create table if not exists registry_users (
  id text primary key,
  institution_id text not null references institutions(id) on delete cascade,
  user_id text unique,
  name text not null,
  email text not null,
  status text not null default 'active' check (status in ('active', 'inactive'))
);

create unique index if not exists students_signup_email_unique
  on students (lower(email)) where email is not null and btrim(email) <> '';
create unique index if not exists lecturers_signup_email_unique
  on lecturers (lower(email)) where email is not null and btrim(email) <> '';
create unique index if not exists registry_users_signup_email_unique
  on registry_users (lower(email));
create unique index if not exists auth_users_email_case_insensitive_unique
  on "user" (lower("email"));

-- Keep exactly one administrator identity and reserve it for the preset email.
update "user" set name = 'AUSTINE' where lower(email) = 'austine.admin@kyu.ac.ke';
update account_roles ar
set role = 'student', identity_id = null, updated_at = now()
where ar.role = 'administrator'
  and not exists (
    select 1 from "user" u
    where u.id = ar.user_id and lower(u.email) = 'austine.admin@kyu.ac.ke'
  );
update account_roles ar
set role = 'administrator', institution_id = 'inst-kyu', identity_id = null, updated_at = now()
from "user" u
where ar.user_id = u.id and lower(u.email) = 'austine.admin@kyu.ac.ke';

insert into account_roles (user_id, role, institution_id)
select u.id, 'administrator', 'inst-kyu'
from "user" u
where lower(u.email) = 'austine.admin@kyu.ac.ke'
  and exists (select 1 from institutions where id = 'inst-kyu')
on conflict (user_id) do update
set role = excluded.role, institution_id = excluded.institution_id,
    identity_id = null, updated_at = now();

create unique index if not exists one_campus_administrator
  on account_roles (role) where role = 'administrator';
