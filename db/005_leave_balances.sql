-- Sick-day entitlement per teacher (entered by the admin) and "choice" vacation days (2 per school year).
alter table teachers add column sick_days_allowed numeric(5,1) not null default 0;

alter table absences drop constraint absences_reason_check;
alter table absences add constraint absences_reason_check check (reason in ('sick','child_sick','reserve','other','vacation'));

create table vacation_requests (
  id serial primary key,
  teacher_id text not null references teachers(id),
  date date not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  created_at timestamptz not null default now()
);
create unique index vacation_one_per_day on vacation_requests (teacher_id, date) where status in ('pending','approved');
