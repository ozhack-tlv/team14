-- Phone alerts for teachers and admins too: a device can follow a class (student view) and/or a staff member.
alter table push_subscriptions alter column class_id drop not null;
alter table push_subscriptions add column teacher_id text references teachers(id) on delete cascade;
create index on push_subscriptions (teacher_id);

-- Every in-app notification is also sent once to the teacher's phone. Old ones count as already sent.
alter table notifications add column pushed_at timestamptz;
update notifications set pushed_at = created_at;
