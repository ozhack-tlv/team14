-- A teacher who was assigned a substitution can tell the admin they cannot take it, with a reason.
create table substitution_declines (
  id serial primary key,
  teacher_id text not null references teachers(id),
  lesson_id text not null references lessons(id),
  date date not null,
  period int not null,
  subject text not null,
  class_names text not null,
  reason text not null,
  note text not null,
  status text not null default 'open' check (status in ('open','handled')),
  created_at timestamptz not null default now()
);
create unique index substitution_declines_open on substitution_declines (teacher_id, lesson_id, date) where status = 'open';
