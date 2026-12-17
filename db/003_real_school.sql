-- Real school model (replaces the demo-only tables from 002).
-- Lessons are shared by several classes and run in parallel (groups, majors, ability levels).
-- Division ids stay 'middle' / 'high' (high = חטיבה עליונה).

delete from schedule_versions;
drop table if exists unresolved_cases;
drop table if exists daily_lessons;
drop table if exists absences;
drop table if exists teacher_unavailability;
drop table if exists weekly_lessons;
drop table if exists teacher_subjects;
drop table if exists teacher_divisions;
drop table if exists teachers;
drop table if exists classes;
drop table if exists grades;
drop table if exists subjects;
drop table if exists rooms;
drop table if exists time_slots;

update division_policies set max_period = 9 where division_id = 'middle';
update division_policies set max_period = 10 where division_id = 'high';

create table bell_times (
  period int primary key check (period between 0 and 10),
  starts text not null,
  ends text not null
);
create table grades (
  id text primary key,
  name text not null,
  grade_order int not null,
  division_id text not null references divisions(id)
);
create table teachers (
  id text primary key,
  full_name text not null,
  active boolean not null default true
);
create table teacher_divisions (
  teacher_id text not null references teachers(id),
  division_id text not null references divisions(id),
  primary key (teacher_id, division_id)
);
create table subjects (
  id text primary key,
  name text not null,
  base_name text not null,
  is_major boolean not null default false
);
create table teacher_subjects (
  teacher_id text not null references teachers(id),
  subject_id text not null references subjects(id),
  primary key (teacher_id, subject_id)
);
create table rooms (
  id text primary key,
  name text not null,
  code text,
  building text
);
create table classes (
  id text primary key,
  site_id int unique,
  name text not null,
  grade_id text not null references grades(id),
  class_number int,
  homeroom_teacher_id text references teachers(id)
);
create table study_groups (
  id text primary key,
  name text not null,
  subject_id text references subjects(id),
  teacher_id text references teachers(id),
  kind text not null
);
create table study_group_classes (
  group_id text not null references study_groups(id),
  class_id text not null references classes(id),
  primary key (group_id, class_id)
);

-- The REGULAR weekly timetable. One row per (day, period, subject, teacher, room);
-- shared by one or more classes. Never overwritten by one-time absences.
create table lessons (
  id text primary key,
  day int not null check (day between 0 and 5),
  period int not null references bell_times(period),
  subject_id text not null references subjects(id),
  teacher_id text references teachers(id),
  room_id text references rooms(id),
  group_id text references study_groups(id),
  locked boolean not null default false,
  is_active boolean not null default true
);
create index on lessons (day, period);
create index on lessons (teacher_id, day);
create table lesson_classes (
  lesson_id text not null references lessons(id),
  class_id text not null references classes(id),
  primary key (lesson_id, class_id)
);
create index on lesson_classes (class_id);

-- חמד"ע slots: managed outside the app, but the class is busy in them.
create table external_slots (
  id serial primary key,
  class_id text not null references classes(id),
  day int not null,
  period int not null,
  subject text,
  teacher text,
  room text,
  unique (class_id, day, period, subject)
);

-- Login profile per teacher. No email, no password until the admin sets them.
create table app_users (
  id serial primary key,
  teacher_id text unique references teachers(id),
  role text not null check (role in ('admin','teacher')),
  username text unique,
  email text,
  password_hash text,
  status text not null default 'pending_activation' check (status in ('pending_activation','active','disabled')),
  created_at timestamptz not null default now()
);

-- Temporary, dated changes scraped from the old site (reference only).
create table timetable_changes (
  id text primary key,
  class_id text references classes(id),
  date date not null,
  period int,
  type text not null,
  text text not null,
  subject text,
  original_teacher text,
  substitute_teacher text,
  is_hemda boolean not null default false
);
create index on timetable_changes (date);
create table change_notices (
  id text primary key,
  class_id text references classes(id),
  tab text not null,
  date date,
  text text not null,
  period_from int,
  period_to int,
  is_hemda boolean not null default false
);

create table teacher_unavailability (
  teacher_id text not null references teachers(id),
  day int not null check (day between 0 and 5),
  period int not null,
  primary key (teacher_id, day, period)
);

create table absences (
  id serial primary key,
  teacher_id text not null references teachers(id),
  date date not null,
  period_from int not null default 0,
  period_to int not null default 10,
  reason text not null check (reason in ('sick','child_sick','reserve','other')),
  note text,
  status text not null default 'active' check (status in ('active','cancelled')),
  created_at timestamptz not null default now()
);
create index on absences (date, status);

create table daily_lessons (
  id serial primary key,
  version_id int not null references schedule_versions(id) on delete cascade,
  lesson_id text not null references lessons(id),
  teacher_id text references teachers(id),
  room_id text references rooms(id),
  period int,                       -- null = cancelled
  original_period int not null,
  status text not null check (status in ('regular','moved','cancelled','substitute')),
  explanation text not null default ''
);
create index on daily_lessons (version_id);

create table unresolved_cases (
  id serial primary key,
  version_id int not null references schedule_versions(id) on delete cascade,
  lesson_id text references lessons(id),
  description text not null
);
