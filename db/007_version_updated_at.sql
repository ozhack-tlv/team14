-- "Last updated" for a day's schedule: bumped whenever one of its lessons changes (engine or manual edit).
alter table schedule_versions add column updated_at timestamptz not null default now();

create or replace function touch_schedule_version() returns trigger language plpgsql as $$ begin update schedule_versions set updated_at = now() where id = new.version_id; return new; end $$;

create trigger daily_lessons_touch_version after insert or update on daily_lessons for each row execute function touch_schedule_version();
