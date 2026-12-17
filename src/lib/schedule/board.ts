import "server-only";
import { MANUAL_PREFIX } from "./dashboard";
import { sql } from "@/lib/db";
import { dayIndex } from "@/lib/dates";
import { loadEngineInput } from "./load";
import { placedFromRows } from "./edit";

type Row = Record<string, unknown>;
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : typeof v === "string" ? (v.replace(/[{}"]/g, "").split(",").filter(Boolean) as T[]) : []);

export type BoardLesson = {
  lessonId: string; day: number; subject: string; classIds: string[]; classNames: string[]; divisionIds: string[];
  teacherId: string | null; teacher: string | null; originalTeacher: string | null; originalTeacherId: string | null; roomId: string | null; originalRoomId: string | null; room: string | null;
  period: number | null; originalPeriod: number; status: "regular" | "moved" | "cancelled" | "substitute";
  note: string | null; locked: boolean; groupId: string | null; kind: string | null;
  /** true when the admin changed this lesson by hand (e.g. chose to keep it cancelled) */
  manual?: boolean;
};

/** All lessons of one date (working version if there is one, else the regular timetable) or of the whole week. */
export async function boardLessons(opts: { date?: string; week?: boolean }): Promise<{ lessons: BoardLesson[]; version: "published" | "draft" | "regular"; versionId?: number }> {
  const day = opts.date ? dayIndex(opts.date) : -1;
  const base = (await sql`
    select l.id, l.day, l.period, l.locked, l.group_id, sg.kind, s.name as subject, l.teacher_id, t.full_name as teacher,
           l.room_id, r.name as room, array_agg(c.id order by c.name) as class_ids, array_agg(c.name order by c.name) as class_names,
           array_agg(distinct g.division_id) as divisions
    from lessons l join subjects s on s.id = l.subject_id join lesson_classes lc on lc.lesson_id = l.id
    join classes c on c.id = lc.class_id join grades g on g.id = c.grade_id
    left join study_groups sg on sg.id = l.group_id left join teachers t on t.id = l.teacher_id left join rooms r on r.id = l.room_id
    where l.is_active and (${!!opts.week} or l.day = ${day})
    group by l.id, sg.kind, s.name, t.full_name, r.name`) as Row[];

  const toLesson = (r: Row): BoardLesson => ({
    lessonId: r.id as string, day: r.day as number, subject: r.subject as string, classIds: arr<string>(r.class_ids),
    classNames: arr<string>(r.class_names), divisionIds: arr<string>(r.divisions), teacherId: r.teacher_id as string | null,
    teacher: r.teacher as string | null, originalTeacher: r.teacher as string | null, originalTeacherId: r.teacher_id as string | null, roomId: r.room_id as string | null, originalRoomId: r.room_id as string | null,
    room: r.room as string | null, period: r.period as number, originalPeriod: r.period as number, status: "regular",
    note: null, locked: r.locked as boolean, groupId: r.group_id as string | null, kind: r.kind as string | null,
  });
  const lessons = base.map(toLesson);
  if (opts.week || !opts.date) return { lessons, version: "regular" };

  const [v] = await sql`select id, status from schedule_versions where date = ${opts.date} and status in ('published','draft')
                        order by id desc limit 1`;
  if (!v) return { lessons, version: "regular" };
  const [daily, teachers, rooms] = await Promise.all([
    sql`select lesson_id, teacher_id, room_id, period, status, note, explanation from daily_lessons where version_id = ${v.id as number}`,
    sql`select id, full_name from teachers`,
    sql`select id, name from rooms`,
  ]);
  const tn = new Map((teachers as Row[]).map((t) => [t.id as string, t.full_name as string]));
  const rn = new Map((rooms as Row[]).map((r) => [r.id as string, r.name as string]));
  const byId = new Map((daily as Row[]).map((d) => [d.lesson_id as string, d]));
  for (const l of lessons) {
    const d = byId.get(l.lessonId);
    if (!d) continue;
    l.period = d.period as number | null;
    l.teacherId = d.teacher_id as string | null;
    l.teacher = l.teacherId ? tn.get(l.teacherId) ?? null : null;
    l.roomId = d.room_id as string | null;
    l.room = l.roomId ? rn.get(l.roomId) ?? null : null;
    l.status = d.status as BoardLesson["status"];
    l.note = (d.note as string | null) || null;
    l.manual = String(d.explanation ?? "").startsWith(MANUAL_PREFIX);
  }
  return { lessons, version: v.status as "published" | "draft", versionId: v.id as number };
}

export type Candidate = { teacherId: string; name: string; score: number; available: boolean; good: string[]; bad: string[] };

/** Rule-based ranking of substitute teachers for one lesson on one date. No AI. */
export async function rankSubstitutes(date: string, lessonId: string): Promise<{ candidates: Candidate[]; blocked: string | null }> {
  // Read-only: looking at candidates must not create a draft. No working version yet = the regular timetable.
  const [wv] = (await sql`select id from schedule_versions where date = ${date} and status in ('published','draft') order by id desc limit 1`) as Row[];
  const input = await loadEngineInput(date);
  const rows = wv ? ((await sql`select lesson_id, teacher_id, room_id, period, original_period, status, note from daily_lessons where version_id = ${wv.id as number}`) as Row[]) : [];
  const placed = placedFromRows(input, rows.map((r) => ({
    lessonId: r.lesson_id as string, teacherId: r.teacher_id as string | null, roomId: r.room_id as string | null, period: r.period as number | null,
    originalPeriod: r.original_period as number, status: r.status as "regular", note: r.note as string | null,
  })));
  const lesson = placed.find((p) => p.lessonId === lessonId);
  if (!lesson) return { candidates: [], blocked: "השיעור לא נמצא." };
  const period = lesson.period ?? lesson.originalPeriod;
  const notAllowed = lesson.divisionIds.find((d) => !input.policies[d].allowSubstitution);
  const blocked = notAllowed ? `מילוי מקום אינו מותר לפי המדיניות של ${notAllowed === "middle" ? "חטיבת הביניים" : "החטיבה העליונה"}. ההנהלה יכולה לשנות זאת בהגדרות המדיניות.` : null;

  const [knowClass, subsLoad] = await Promise.all([
    sql`select distinct l.teacher_id from lessons l join lesson_classes lc on lc.lesson_id = l.id
        where lc.class_id = any(${lesson.classIds}::text[]) and l.teacher_id is not null`,
    wv ? sql`select teacher_id, count(*)::int as n from daily_lessons where version_id = ${wv.id as number} and status = 'substitute' group by teacher_id` : Promise.resolve([]),
  ]);
  const knows = new Set((knowClass as Row[]).map((r) => r.teacher_id as string));
  const load = new Map((subsLoad as Row[]).map((r) => [r.teacher_id as string, r.n as number]));
  const busy = new Set(placed.filter((p) => p.period !== null && p.teacherId).map((p) => `${p.teacherId}:${p.period}`));

  const candidates: Candidate[] = [];
  for (const t of input.activeTeachers) {
    if (t === lesson.originalTeacherId) continue;
    const good: string[] = [], bad: string[] = [];
    let score = 0;
    if (busy.has(`${t}:${period}`)) bad.push("מלמד/ת בשעה הזו");
    if (input.absent.has(`${t}:${period}`)) bad.push("נעדר/ת");
    if (input.unavailable.has(`${t}:${period}`)) bad.push("סימן/ה שאינו/ה זמין/ה");
    const td = input.teacherDivisions[t] ?? [];
    if (!lesson.divisionIds.every((d) => td.includes(d))) bad.push("לא משויך/ת לחטיבה של השיעור");
    if (bad.length === 0) good.push("פנוי/ה בשעה הזו");
    if ((input.teacherSubjects[t] ?? []).includes(lesson.subjectId)) { score += 40; good.push("מלמד/ת את אותו מקצוע"); }
    if (knows.has(t)) { score += 25; good.push("מכיר/ה את הכיתה"); }
    if (lesson.divisionIds.every((d) => td.includes(d))) { score += 15; good.push("מאותה חטיבה"); }
    const n = load.get(t) ?? 0;
    score -= 10 * n;
    if (n > 0) bad.push(`כבר ${n} החלפות היום`);
    candidates.push({ teacherId: t, name: input.teacherNames[t] ?? t, score, available: bad.filter((b) => !b.startsWith("כבר ")).length === 0, good, bad });
  }
  candidates.sort((a, b) => Number(b.available) - Number(a.available) || b.score - a.score || a.name.localeCompare(b.name, "he"));
  return { candidates, blocked };
}
