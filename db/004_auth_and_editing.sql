-- Real login (username + password, no email), sessions, admin flag on a teacher account,
-- manual editing of daily lessons, and in-app notifications.

alter table app_users add column is_admin boolean not null default false;
alter table app_users add column must_change_password boolean not null default true;

create table sessions (
  token_hash text primary key,
  user_id int not null references app_users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on sessions (user_id);

create table login_attempts (
  id serial primary key,
  username text not null,
  at timestamptz not null default now()
);
create index on login_attempts (username, at);

alter table daily_lessons add column note text;

create table notifications (
  id serial primary key,
  teacher_id text not null references teachers(id),
  title text not null,
  body text not null default '',
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index on notifications (teacher_id, created_at desc);
