-- Items on the timetable that are not regular weekly lessons:
--  * the admin adds an extra lesson or an event at any time (not only on the bell periods)
--    for the whole school, some grades or some classes. These are visible right away.
--  * a teacher asks to add a test, an assignment due date or something else for one of their groups.
--    It waits for the admin's approval (status 'pending') and students see it only once approved.
create table school_events (
  id serial primary key,
  kind text not null check (kind in ('lesson','event','exam','assignment','other')),
  title text not null,
  details text not null default '',
  date date not null,
  starts text check (starts ~ '^\d{2}:\d{2}$'),   -- null = no set time (all day, or a due date)
  ends text check (ends ~ '^\d{2}:\d{2}$'),
  period int,                                      -- a teacher's test inside one of their lessons
  scope text not null check (scope in ('school','grades','classes')),
  target_ids text[] not null default '{}',         -- grade ids or class ids, by scope
  group_id text references study_groups(id),       -- a teacher's group (students who picked other groups don't see it)
  teacher_id text references teachers(id),         -- who teaches / runs it
  room text not null default '',
  requested_by text references teachers(id),       -- null = added by the admin
  status text not null default 'approved' check (status in ('pending','approved','rejected','cancelled')),
  admin_note text not null default '',
  created_at timestamptz not null default now()
);
create index on school_events (date, status);
create index on school_events (requested_by);
