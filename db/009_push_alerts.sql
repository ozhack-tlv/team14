-- Phone alerts for students (Web Push). No names: only the device's push address and the class/groups it follows.
create table push_subscriptions (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  class_id text not null references classes(id) on delete cascade,
  group_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on push_subscriptions (class_id);

-- Cancellations already announced, so each one is sent once (and a "it's back on" alert if it is undone).
create table push_sent (
  date date not null,
  lesson_id text not null references lessons(id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (date, lesson_id)
);
