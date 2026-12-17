-- SchoolFlow core schema. Division separation: grade -> division, class -> grade.
create table divisions (
  id text primary key check (id in ('middle','high')),
  name text not null
);
insert into divisions values ('middle','חטיבת ביניים'), ('high','חטיבה עליונה');

-- Separate, admin-editable policy per division (never one rule for the whole school)
create table division_policies (
  division_id text primary key references divisions(id),
  allow_substitution boolean not null,
  allow_early_release boolean not null,
  allow_late_start boolean not null,
  max_period int not null,
  updated_at timestamptz not null default now()
);
insert into division_policies values
  ('middle', true,  false, false, 7, now()),
  ('high',   false, true,  true,  8, now());

create table grades (
  id serial primary key,
  name text not null unique,
  division_id text not null references divisions(id)
);
create table classes (
  id serial primary key,
  name text not null unique,
  grade_id int not null references grades(id)
);
create table subjects (id serial primary key, name text not null unique);
create table rooms (id serial primary key, name text not null unique);
create table teachers (
  id serial primary key,
  name text not null,
  active boolean not null default true,
  is_demo boolean not null default true
);
create table teacher_divisions (
  teacher_id int not null references teachers(id),
  division_id text not null references divisions(id),
  primary key (teacher_id, division_id)
);
create table teacher_subjects (
  teacher_id int not null references teachers(id),
  subject_id int not null references subjects(id),
  primary key (teacher_id, subject_id)
);
create table time_slots (
  period int primary key,
  starts text not null,
  ends text not null
);
insert into time_slots values
  (1,'08:00','08:45'),(2,'08:50','09:35'),(3,'09:55','10:40'),(4,'10:45','11:30'),
  (5,'11:50','12:35'),(6,'12:40','13:25'),(7,'13:30','14:15'),(8,'14:20','15:05');

-- The ORIGINAL weekly schedule. Never overwritten by a one-time absence.
create table weekly_lessons (
  id serial primary key,
  day int not null check (day between 0 and 4), -- 0 = Sunday
  period int not null references time_slots(period),
  class_id int not null references classes(id),
  teacher_id int not null references teachers(id),
  subject_id int not null references subjects(id),
  room_id int references rooms(id),
  locked boolean not null default false,
  unique (day, period, class_id)
);
create index on weekly_lessons (day, teacher_id);

create table teacher_unavailability (
  teacher_id int not null references teachers(id),
  day int not null check (day between 0 and 4),
  period int not null references time_slots(period),
  primary key (teacher_id, day, period)
);

create table absences (
  id serial primary key,
  teacher_id int not null references teachers(id),
  date date not null,
  period_from int not null default 1,
  period_to int not null default 8,
  reason text not null check (reason in ('sick','child_sick','reserve','other')),
  note text,                     -- never shown to students or other teachers
  status text not null default 'active' check (status in ('active','cancelled')),
  created_at timestamptz not null default now()
);
create index on absences (date, status);

-- Computed versions per date, kept apart from the original and from what was published.
create table schedule_versions (
  id serial primary key,
  date date not null,
  status text not null default 'draft' check (status in ('draft','published','superseded')),
  summary jsonb not null default '{}',
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create index on schedule_versions (date, status);

create table daily_lessons (
  id serial primary key,
  version_id int not null references schedule_versions(id) on delete cascade,
  weekly_lesson_id int references weekly_lessons(id),
  class_id int not null references classes(id),
  subject_id int not null references subjects(id),
  teacher_id int references teachers(id),
  room_id int references rooms(id),
  period int,                    -- null = cancelled
  original_period int not null,
  status text not null check (status in ('regular','moved','cancelled','substitute')),
  explanation text not null default ''
);
create index on daily_lessons (version_id, class_id);

create table unresolved_cases (
  id serial primary key,
  version_id int not null references schedule_versions(id) on delete cascade,
  class_id int references classes(id),
  description text not null
);
