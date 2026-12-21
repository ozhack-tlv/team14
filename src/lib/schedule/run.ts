import "server-only";
import { sql } from "@/lib/db";
import { solve } from "@/lib/engine/engine";
import type { EngineResult, LessonStatus } from "@/lib/engine/types";
import { loadEngineInput } from "./load";
import { alertAfter, alertCancellations, alertStaff } from "@/lib/push";

type Row = Record<string, unknown>;
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : typeof v === "string" ? (v.replace(/[{}"]/g, "").split(",").filter(Boolean) as T[]) : []);

/** Computes a DRAFT version for the date. The original weekly schedule is never touched. */
export async function computeDraft(date: string, opts: { optimize?: boolean } = {}) {
  const input = await loadEngineInput(date);
  // optimize:false = regular timetable + cancellations only (a clean starting point for manual editing)
  const result = solve(opts.optimize === false ? { ...input, deadlineMs: 0 } : input);
  await sql`update schedule_versions set status = 'superseded' where date = ${date} and status = 'draft'`;
  const [{ id }] = (await sql`
    insert into schedule_versions (date, summary)
    values (${date}, ${JSON.stringify({ ...result.stats, violations: result.violations.length })}::jsonb)
    returning id`) as { id: number }[];
  const p = result.placed;
  if (p.length) {
    await sql`
      insert into daily_lessons (version_id, lesson_id, teacher_id, room_id, period, original_period, status, explanation)
      select ${id}, * from unnest(
        ${p.map((x) => x.lessonId)}::text[], ${p.map((x) => x.teacherId)}::text[], ${p.map((x) => x.roomId)}::text[],
        ${p.map((x) => x.period)}::int[], ${p.map((x) => x.originalPeriod)}::int[],
        ${p.map((x) => x.status)}::text[], ${p.map((x) => x.explanation)}::text[])`;
  }
  if (result.unresolved.length) {
    await sql`
      insert into unresolved_cases (version_id, lesson_id, description)
      select ${id}, * from unnest(${result.unresolved.map((u) => u.lessonId)}::text[], ${result.unresolved.map((u) => u.description)}::text[])`;
  }
  return { versionId: id, result };
}

/** Publishes a draft only if it has no validation violations. */
export async function publishVersion(versionId: number) {
  const [v] = (await sql`select date::text as date, summary from schedule_versions where id = ${versionId} and status = 'draft'`) as {
    date: string; summary: { violations?: number };
  }[];
  if (!v) return { ok: false as const, error: "הגרסה לא נמצאה או שכבר פורסמה" };
  if ((v.summary.violations ?? 0) > 0) return { ok: false as const, error: "לא ניתן לפרסם גרסה שנכשלה בבדיקת תקינות" };
  await sql`update schedule_versions set status = 'superseded' where date = ${v.date} and status = 'published'`;
  await sql`update schedule_versions set status = 'published', published_at = now() where id = ${versionId}`;
  // tell every teacher whose lessons changed
  await sql`
    insert into notifications (teacher_id, title, body)
    select distinct t.teacher_id, 'עודכנה מערכת השעות ל-' || to_char(${v.date}::date, 'DD.MM'),
           'יש שינוי במערכת שלך. פרטים בדף הבית.'
    from (select d.teacher_id from daily_lessons d where d.version_id = ${versionId} and d.status <> 'regular' and d.teacher_id is not null
          union select l.teacher_id from daily_lessons d join lessons l on l.id = d.lesson_id
                where d.version_id = ${versionId} and d.status <> 'regular' and l.teacher_id is not null) t`;
  // phone alerts after the response: cancellations to students, the notifications above to teachers
  alertAfter(async () => { await alertCancellations(v.date); await alertStaff(); });
  return { ok: true as const };
}

/** One lesson as shown in the UI (draft, published, or simulated). */
export type ViewRow = {
  lessonId: string; subject: string; classIds: string[]; classNames: string[]; divisionIds: string[];
  originalPeriod: number; period: number | null; teacher: string | null; originalTeacher: string | null;
  room: string | null; status: LessonStatus; explanation: string; roomChanged?: boolean; note?: string | null;
};

export function rowsFromResult(result: EngineResult, input: Awaited<ReturnType<typeof loadEngineInput>>): ViewRow[] {
  return result.placed.map((p) => ({
    lessonId: p.lessonId, subject: p.subjectName, classIds: p.classIds,
    classNames: p.classIds.map((c) => input.classNames[c] ?? c), divisionIds: p.divisionIds,
    originalPeriod: p.originalPeriod, period: p.period,
    teacher: p.teacherId ? input.teacherNames[p.teacherId] ?? null : null,
    originalTeacher: p.originalTeacherId ? input.teacherNames[p.originalTeacherId] ?? null : null,
    room: null, status: p.status, explanation: p.explanation,
  }));
}

/** Rows of a stored version (draft or published) for the admin. */
export async function versionRows(versionId: number): Promise<ViewRow[]> {
  const rows = (await sql`
    select d.lesson_id, d.period, d.original_period, d.status, d.explanation, d.note, (d.room_id is distinct from l.room_id) as room_changed, s.name as subject,
           t.full_name as teacher, ot.full_name as original_teacher, r.name as room,
           array_agg(c.id order by c.name) as class_ids, array_agg(c.name order by c.name) as class_names,
           array_agg(distinct g.division_id) as divisions
    from daily_lessons d join lessons l on l.id = d.lesson_id join subjects s on s.id = l.subject_id
    join lesson_classes lc on lc.lesson_id = l.id join classes c on c.id = lc.class_id join grades g on g.id = c.grade_id
    left join teachers t on t.id = d.teacher_id left join teachers ot on ot.id = l.teacher_id
    left join rooms r on r.id = d.room_id
    where d.version_id = ${versionId}
    group by d.id, l.room_id, s.name, t.full_name, ot.full_name, r.name`) as Row[];
  return rows.map((r) => ({
    lessonId: r.lesson_id as string, subject: r.subject as string, classIds: arr<string>(r.class_ids),
    classNames: arr<string>(r.class_names), divisionIds: arr<string>(r.divisions),
    originalPeriod: r.original_period as number, period: r.period as number | null,
    teacher: r.teacher as string | null, originalTeacher: r.original_teacher as string | null,
    room: r.room as string | null, status: r.status as LessonStatus, explanation: r.explanation as string,
    roomChanged: r.room_changed === true, note: (r.note as string | null) ?? null,
  }));
}

export type DayLesson = {
  period: number | null; originalPeriod: number; subject: string; teacher: string | null; room: string | null;
  status: LessonStatus; groupId: string | null; kind: string | null; note: string | null; roomChanged?: boolean;
};

/** What a class sees on a date: the published version if any, else the regular timetable. */
export async function classDay(classId: string, date: string, dayIdx: number) {
  const published = (await sql`
    select d.period, d.original_period, d.status, d.note, s.name as subject, t.full_name as teacher, r.name as room,
           l.group_id, sg.kind, (d.room_id is distinct from l.room_id) as room_changed
    from daily_lessons d join schedule_versions v on v.id = d.version_id and v.date = ${date} and v.status = 'published'
    join lesson_classes lc on lc.lesson_id = d.lesson_id and lc.class_id = ${classId}
    join lessons l on l.id = d.lesson_id join subjects s on s.id = l.subject_id
    left join study_groups sg on sg.id = l.group_id
    left join teachers t on t.id = d.teacher_id left join rooms r on r.id = d.room_id`) as Row[];
  const isPublished = published.length > 0;
  const regular = isPublished
    ? published
    : ((await sql`
        select l.period, l.period as original_period, 'regular' as status, null as note, s.name as subject,
               t.full_name as teacher, r.name as room, l.group_id, sg.kind
        from lessons l join lesson_classes lc on lc.lesson_id = l.id and lc.class_id = ${classId}
        join subjects s on s.id = l.subject_id left join study_groups sg on sg.id = l.group_id
        left join teachers t on t.id = l.teacher_id left join rooms r on r.id = l.room_id
        where l.day = ${dayIdx} and l.is_active`) as Row[]);
  const external = (await sql`select period, subject from external_slots where class_id = ${classId} and day = ${dayIdx}`) as Row[];
  const lessons: DayLesson[] = regular.map((r) => ({
    period: r.period as number | null, originalPeriod: r.original_period as number, subject: r.subject as string,
    teacher: r.teacher as string | null, room: r.room as string | null, status: r.status as LessonStatus,
    groupId: r.group_id as string | null, kind: r.kind as string | null, note: r.note as string | null,
    roomChanged: r.room_changed === true,
  }));
  return { lessons, published: isPublished, external: external.map((e) => ({ period: e.period as number, subject: (e.subject as string) ?? 'חמד"ע' })) };
}
