// node scripts/import-school.mjs <data-folder>
// Imports the school's scraped timetable (JSON files) into the SchoolFlow tables.
// Idempotent: upserts by the data's own ids. Never overwrites an existing user's email/password/status.
// Runs over HTTPS in ONE transaction. The data folder is NOT part of the repo (real personal data).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";
import { requireDatabaseUrl } from "./env.mjs";

const dir = process.argv[2];
if (!dir) {
  console.error("usage: node scripts/import-school.mjs <data-folder>");
  process.exit(1);
}
const load = (f) => JSON.parse(readFileSync(join(dir, `${f}.json`), "utf8"));
const sql = neon(requireDatabaseUrl());
const q = [];
const DIV = { middle: "middle", upper: "high", high: "high" };
const DAYS = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5 };

// Bulk upsert with unnest: cols = [[name, pgType]]
function bulk(table, cols, rows, conflict) {
  if (!rows.length) return;
  const names = cols.map((c) => c[0]).join(", ");
  const args = cols.map((c, i) => `$${i + 1}::${c[1]}[]`).join(", ");
  const params = cols.map((_, i) => rows.map((r) => r[i] ?? null));
  q.push(sql.query(`insert into ${table} (${names}) select * from unnest(${args}) ${conflict}`, params));
}

const grades = load("grades"), classes = load("classes"), teachers = load("teachers"), subjects = load("subjects");
const rooms = load("rooms"), bells = load("bell_times"), groups = load("groups"), lessons = load("lessons");
const changes = load("changes"), notices = load("change_lists"), excluded = load("excluded_hemda");

const teacherIds = new Set(teachers.map((t) => t.teacher_id));
const subjectIds = new Set(subjects.map((s) => s.subject_id));
const roomIds = new Set(rooms.map((r) => r.room_id));
const classIds = new Set(classes.map((c) => c.class_id));
const groupIds = new Set(groups.map((g) => g.group_id));

bulk("bell_times", [["period", "int"], ["starts", "text"], ["ends", "text"]],
  bells.map((b) => [b.period, b.start_time, b.end_time]),
  "on conflict (period) do update set starts = excluded.starts, ends = excluded.ends");

bulk("grades", [["id", "text"], ["name", "text"], ["grade_order", "int"], ["division_id", "text"]],
  grades.map((g) => [g.grade_id, g.name, g.order, DIV[g.division]]),
  "on conflict (id) do update set name = excluded.name, grade_order = excluded.grade_order, division_id = excluded.division_id");

// active is never overwritten on re-import
bulk("teachers", [["id", "text"], ["full_name", "text"]], teachers.map((t) => [t.teacher_id, t.full_name]),
  "on conflict (id) do update set full_name = excluded.full_name");
bulk("teacher_divisions", [["teacher_id", "text"], ["division_id", "text"]],
  teachers.flatMap((t) => (t.division === "both" ? ["middle", "high"] : [DIV[t.division]]).map((d) => [t.teacher_id, d])),
  "on conflict do nothing");

bulk("subjects", [["id", "text"], ["name", "text"], ["base_name", "text"], ["is_major", "bool"]],
  subjects.map((s) => [s.subject_id, s.name, s.base_name, s.is_major]),
  "on conflict (id) do update set name = excluded.name, base_name = excluded.base_name, is_major = excluded.is_major");
bulk("teacher_subjects", [["teacher_id", "text"], ["subject_id", "text"]],
  teachers.flatMap((t) => t.subject_ids.filter((s) => subjectIds.has(s)).map((s) => [t.teacher_id, s])),
  "on conflict do nothing");

bulk("rooms", [["id", "text"], ["name", "text"], ["code", "text"], ["building", "text"]],
  rooms.map((r) => [r.room_id, r.name, r.code, r.building]),
  "on conflict (id) do update set name = excluded.name, code = excluded.code, building = excluded.building");

bulk("classes", [["id", "text"], ["site_id", "int"], ["name", "text"], ["grade_id", "text"], ["class_number", "int"], ["homeroom_teacher_id", "text"]],
  classes.map((c) => [c.class_id, c.site_id, c.name, `grade_${c.grade === "ז" ? 7 : c.grade === "ח" ? 8 : c.grade === "ט" ? 9 : c.grade === "י" ? 10 : c.grade === "יא" ? 11 : 12}`, c.class_number,
    teacherIds.has(c.homeroom_teacher_id) ? c.homeroom_teacher_id : null]),
  "on conflict (id) do update set name = excluded.name, grade_id = excluded.grade_id, homeroom_teacher_id = excluded.homeroom_teacher_id");

bulk("study_groups", [["id", "text"], ["name", "text"], ["subject_id", "text"], ["teacher_id", "text"], ["kind", "text"]],
  groups.map((g) => [g.group_id, g.name, subjectIds.has(g.subject_id) ? g.subject_id : null, teacherIds.has(g.teacher_id) ? g.teacher_id : null, g.kind]),
  "on conflict (id) do update set name = excluded.name, kind = excluded.kind");
bulk("study_group_classes", [["group_id", "text"], ["class_id", "text"]],
  groups.flatMap((g) => g.class_ids.filter((c) => classIds.has(c)).map((c) => [g.group_id, c])),
  "on conflict do nothing");

bulk("lessons", [["id", "text"], ["day", "int"], ["period", "int"], ["subject_id", "text"], ["teacher_id", "text"], ["room_id", "text"], ["group_id", "text"]],
  lessons.map((l) => [l.lesson_id, l.day_of_week, l.period, l.subject_id, teacherIds.has(l.teacher_id) ? l.teacher_id : null,
    roomIds.has(l.room_id) ? l.room_id : null, groupIds.has(l.group_id) ? l.group_id : null]),
  "on conflict (id) do update set day = excluded.day, period = excluded.period, subject_id = excluded.subject_id, teacher_id = excluded.teacher_id, room_id = excluded.room_id, group_id = excluded.group_id, is_active = true");
bulk("lesson_classes", [["lesson_id", "text"], ["class_id", "text"]],
  lessons.flatMap((l) => l.class_ids.filter((c) => classIds.has(c)).map((c) => [l.lesson_id, c])),
  "on conflict do nothing");

// חמד"ע: the class is occupied, no teacher/lesson profiles created
const norm = (s) => String(s).replace(/['"׳"]/g, "");
const byName = new Map(classes.map((c) => [norm(c.name), c.class_id]));
const ext = excluded.class_appearances.map((a) => [byName.get(norm(a.class)), DAYS[a.day], a.period, a.subject, a.teacher, a.room]).filter((r) => r[0] && r[1] !== undefined);
bulk("external_slots", [["class_id", "text"], ["day", "int"], ["period", "int"], ["subject", "text"], ["teacher", "text"], ["room", "text"]], ext,
  "on conflict (class_id, day, period, subject) do nothing");

// One pending login profile per teacher: no email, no password. Existing users are never touched.
const used = new Set();
const users = teachers.map((t) => {
  let name = t.full_name, n = 2;
  while (used.has(name)) name = `${t.full_name} ${n++}`;
  used.add(name);
  return [t.teacher_id, "teacher", name];
});
bulk("app_users", [["teacher_id", "text"], ["role", "text"], ["username", "text"]], users, "on conflict (teacher_id) do nothing");

bulk("timetable_changes", [["id", "text"], ["class_id", "text"], ["date", "date"], ["period", "int"], ["type", "text"], ["text", "text"], ["subject", "text"], ["original_teacher", "text"], ["substitute_teacher", "text"], ["is_hemda", "bool"]],
  changes.filter((c) => classIds.has(c.class_id)).map((c) => [c.change_id, c.class_id, c.date, c.period, c.type, c.text, c.subject, c.original_teacher, c.substitute_teacher, !!c.is_hemda]),
  "on conflict (id) do update set text = excluded.text, type = excluded.type");
bulk("change_notices", [["id", "text"], ["class_id", "text"], ["tab", "text"], ["date", "date"], ["text", "text"], ["period_from", "int"], ["period_to", "int"], ["is_hemda", "bool"]],
  notices.filter((n) => classIds.has(n.class_id)).map((n) => [n.notice_id, n.class_id, n.tab, n.date, n.text, n.period_from, n.period_to, !!n.is_hemda]),
  "on conflict (id) do update set text = excluded.text");

await sql.transaction(q);

const [c] = await sql.query(`select
  (select count(*)::int from teachers) teachers,
  (select count(*)::int from app_users where role = 'teacher' and status = 'pending_activation') users,
  (select count(*)::int from classes) classes,
  (select count(*)::int from lessons where is_active) lessons,
  (select count(*)::int from lesson_classes) links,
  (select count(*)::int from timetable_changes) changes,
  (select count(*)::int from external_slots) external`);
console.log("✅ נטען:", JSON.stringify(c));
console.log("צפוי: teachers 110, users 110, classes 36, lessons 1613, links 3704, changes 902");
