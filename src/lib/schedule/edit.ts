import "server-only";
import { alertAfter, alertCancellations, alertStaff } from "@/lib/push";
import { sql } from "@/lib/db";
import { buildBlocks } from "@/lib/engine/blocks";
import type { EngineInput, Placed } from "@/lib/engine/types";
import { validate } from "@/lib/engine/validator";
import { addDays, dayIndex, todayIL } from "@/lib/dates";
import { loadEngineInput } from "./load";
import { computeDraft } from "./run";

type Row = Record<string, unknown>;

export type Edit =
  | { kind: "substitute"; lessonId: string; teacherId: string }
  | { kind: "room"; lessonId: string; roomId: string | null }
  | { kind: "move"; lessonId: string; period: number }
  | { kind: "swap"; lessonId: string; withLessonId: string }
  | { kind: "cancel"; lessonId: string }
  | { kind: "restore"; lessonId: string }
  | { kind: "note"; lessonId: string; note: string };

export type EditResult = { ok: true; message: string } | { ok: false; errors: string[] };

/** The version being edited for a date: the published one (changes apply immediately) or a draft. */
export async function ensureWorkingVersion(date: string): Promise<{ id: number; status: "draft" | "published" }> {
  // The newest version of the day: a draft computed after publishing is where new edits belong.
  const [v] = await sql`select id, status from schedule_versions where date = ${date} and status in ('published','draft') order by id desc limit 1`;
  if (v) return { id: v.id as number, status: v.status as "draft" | "published" };
  const { versionId } = await computeDraft(date, { optimize: false });
  return { id: versionId, status: "draft" };
}

type DRow = { lessonId: string; teacherId: string | null; roomId: string | null; period: number | null; originalPeriod: number; status: Placed["status"]; note: string | null };

async function loadRows(versionId: number): Promise<DRow[]> {
  const rows = (await sql`select lesson_id, teacher_id, room_id, period, original_period, status, note from daily_lessons where version_id = ${versionId}`) as Row[];
  return rows.map((r) => ({
    lessonId: r.lesson_id as string, teacherId: r.teacher_id as string | null, roomId: r.room_id as string | null,
    period: r.period as number | null, originalPeriod: r.original_period as number, status: r.status as Placed["status"], note: r.note as string | null,
  }));
}

export function placedFromRows(input: EngineInput, rows: DRow[]): Placed[] {
  const { blockOf } = buildBlocks(input.lessons);
  const byId = new Map(rows.map((r) => [r.lessonId, r]));
  return input.lessons.map((l) => {
    const r = byId.get(l.id);
    return {
      lessonId: l.id, blockId: blockOf.get(l.id)!, classIds: l.classIds, divisionIds: l.divisionIds, subjectId: l.subjectId,
      subjectName: l.subjectName, roomId: r ? r.roomId : l.roomId, locked: l.locked, originalPeriod: l.period,
      originalTeacherId: l.teacherId, period: r ? r.period : l.period, teacherId: r ? r.teacherId : l.teacherId,
      status: r ? r.status : "regular", explanation: r?.note ?? "",
    };
  });
}

const statusOf = (p: Placed): Placed["status"] =>
  p.period === null ? "cancelled" : p.teacherId !== p.originalTeacherId ? "substitute" : p.period !== p.originalPeriod ? "moved" : "regular";

async function notify(teacherId: string | null, title: string, body: string) {
  if (teacherId) await sql`insert into notifications (teacher_id, title, body) values (${teacherId}, ${title}, ${body})`;
}

/** Applies a ONE-DAY edit to the working version, after the independent validator approves it. */
export async function applyDayEdit(date: string, edit: Edit): Promise<EditResult> {
  const wv = await ensureWorkingVersion(date);
  const input = await loadEngineInput(date);
  const rows = await loadRows(wv.id);
  if (rows.length && rows.length !== input.lessons.length)
    return { ok: false, errors: ["מערכת השעות הקבועה השתנתה מאז החישוב. הפעילו חישוב מחדש."] };
  const placed = placedFromRows(input, rows);
  const original = new Map(placed.map((p) => [p.lessonId, { ...p }]));
  const t = placed.find((p) => p.lessonId === edit.lessonId);
  if (!t) return { ok: false, errors: ["השיעור לא נמצא ביום הזה."] };
  const lessonName = `${t.subjectName} (${t.classIds.map((c) => input.classNames[c] ?? c).slice(0, 3).join(", ")})`;
  const tn = (id: string | null) => (id ? input.teacherNames[id] ?? id : "");
  let message = "";

  switch (edit.kind) {
    case "substitute":
      t.teacherId = edit.teacherId; t.status = "substitute"; if (t.period === null) t.period = t.originalPeriod;
      message = `${tn(edit.teacherId)} שובץ/ה כמחליף/ה ב${lessonName}.`;
      break;
    case "room":
      t.roomId = edit.roomId; message = "החדר עודכן.";
      break;
    case "move":
      if (t.locked) return { ok: false, errors: [`השיעור ${lessonName} נעול ואי אפשר להזיז אותו.`] };
      if (t.period === null) t.teacherId = t.originalTeacherId;
      t.period = edit.period; t.status = statusOf(t);
      message = `השיעור ${lessonName} הועבר לשעה ${edit.period}.`;
      break;
    case "swap": {
      const o = placed.find((p) => p.lessonId === edit.withLessonId);
      if (!o || o.period === null || t.period === null) return { ok: false, errors: ["אי אפשר להחליף עם שיעור מבוטל."] };
      if (t.locked || o.locked) return { ok: false, errors: ["אחד השיעורים נעול."] };
      [t.period, o.period] = [o.period, t.period];
      t.status = statusOf(t); o.status = statusOf(o);
      message = "השעות הוחלפו.";
      break;
    }
    case "cancel":
      t.period = null; t.teacherId = null; t.status = "cancelled"; message = `השיעור ${lessonName} בוטל.`;
      break;
    case "restore":
      t.period = t.originalPeriod; t.teacherId = t.originalTeacherId; t.status = "regular"; message = `השיעור ${lessonName} הוחזר.`;
      break;
    case "note":
      t.explanation = edit.note.slice(0, 200); message = "ההערה נשמרה.";
      break;
  }

  // Refuse only problems this edit CREATES. Problems the day already had (e.g. an absence reported after
  // publishing leaves the absent teacher's other lessons waiting) must not block fixing them one by one.
  const already = new Set(validate(input, [...original.values()]).map((v) => v.message));
  const violations = validate(input, placed).map((v) => v.message).filter((m) => !already.has(m));
  // a changed room must be free at that period (the validator only checks moved lessons)
  const { blockOf } = buildBlocks(input.lessons);
  for (const p of placed) {
    const before = original.get(p.lessonId)!;
    if (p.roomId && p.period !== null && p.roomId !== before.roomId &&
        placed.some((q) => q !== p && q.period === p.period && q.roomId === p.roomId && blockOf.get(q.lessonId) !== blockOf.get(p.lessonId)))
      violations.push("החדר שנבחר תפוס בשעה הזו.");
  }
  if (violations.length) return { ok: false, errors: [...new Set(violations)].slice(0, 4) };

  for (const p of placed) {
    const b = original.get(p.lessonId)!;
    // the edited lesson is always written, so "keep it cancelled" records the admin's decision
    if (p.lessonId !== edit.lessonId && b.period === p.period && b.teacherId === p.teacherId && b.roomId === p.roomId && b.status === p.status && b.explanation === p.explanation) continue;
    const text = edit.kind === "note" ? p.explanation : `שינוי ידני על ידי ההנהלה: ${message}`;
    await sql`update daily_lessons set teacher_id = ${p.teacherId}, room_id = ${p.roomId}, period = ${p.period},
              status = ${p.status}, note = ${edit.kind === "note" ? p.explanation : null}, explanation = ${text}
              where version_id = ${wv.id} and lesson_id = ${p.lessonId}`;
  }
  if (edit.kind === "substitute")
    await notify(edit.teacherId, `שובצת כמחליף/ה ב${lessonName}`, `שעה ${t.period} בתאריך ${date.split("-").reverse().join(".")}.`);
  if (wv.status === "published" && edit.kind !== "note")
    await notify(t.originalTeacherId, "עודכנה מערכת השעות שלך", `${message} (${date.split("-").reverse().join(".")})`);
  // the substitute who was taken off this lesson hears about it too
  const before = original.get(edit.lessonId)!;
  if (before.status === "substitute" && before.teacherId && before.teacherId !== t.teacherId)
    await notify(before.teacherId, `בוטל השיבוץ שלך כמחליף/ה ב${lessonName}`, `שעה ${before.period} בתאריך ${date.split("-").reverse().join(".")}. אין צורך להגיע.`);
  else if (before.status === "substitute" && t.teacherId === before.teacherId && t.period !== null && t.period !== before.period)
    await notify(t.teacherId, `מילוי המקום שלך הועבר לשעה ${t.period}`, `${lessonName}, במקום שעה ${before.period}, בתאריך ${date.split("-").reverse().join(".")}.`);
  alertAfter(async () => { if (wv.status === "published") await alertCancellations(date); await alertStaff(); });
  return { ok: true, message };
}

/** Next calendar date that falls on the given weekday (0 = Sunday). Used to validate weekly edits. */
export function dateForDay(day: number) {
  let d = todayIL();
  while (dayIndex(d) !== day) d = addDays(d, 1);
  return d;
}

export type WeeklyEdit =
  | { kind: "teacher"; lessonId: string; teacherId: string | null }
  | { kind: "room"; lessonId: string; roomId: string | null }
  | { kind: "move"; lessonId: string; period: number }
  | { kind: "swap"; lessonId: string; withLessonId: string };

/** Applies a PERMANENT change to the weekly timetable (validated against the regular day). */
export async function applyWeeklyEdit(edit: WeeklyEdit): Promise<EditResult> {
  const [row] = await sql`select day from lessons where id = ${edit.lessonId} and is_active`;
  if (!row) return { ok: false, errors: ["השיעור לא נמצא."] };
  const input = await loadEngineInput(dateForDay(row.day as number), []);
  const placed = placedFromRows(input, []);
  const original = new Map(placed.map((p) => [p.lessonId, { ...p }]));
  const t = placed.find((p) => p.lessonId === edit.lessonId)!;
  if (edit.kind === "teacher") { t.teacherId = edit.teacherId; t.originalTeacherId = edit.teacherId; }
  if (edit.kind === "room") t.roomId = edit.roomId;
  if (edit.kind === "move") { if (t.locked) return { ok: false, errors: ["השיעור נעול."] }; t.period = edit.period; t.originalPeriod = edit.period; }
  if (edit.kind === "swap") {
    const o = placed.find((p) => p.lessonId === edit.withLessonId);
    if (!o) return { ok: false, errors: ["שיעור ההחלפה לא נמצא ביום הזה."] };
    if (t.locked || o.locked) return { ok: false, errors: ["אחד השיעורים נעול."] };
    [t.period, o.period] = [o.period, t.period];
    t.originalPeriod = t.period!; o.originalPeriod = o.period!;
  }
  // validate the NEW regular timetable as if nothing was moved (moved flags compare to the new base)
  const check = { ...input, lessons: input.lessons.map((l) => { const p = placed.find((x) => x.lessonId === l.id)!; return { ...l, period: p.period!, teacherId: p.teacherId, roomId: p.roomId }; }) };
  const violations = validate(check, placed.map((p) => ({ ...p, originalPeriod: p.period!, status: "regular" as const }))).map((v) => v.message);
  const { blockOf } = buildBlocks(check.lessons);
  for (const p of placed) {
    const b = original.get(p.lessonId)!;
    if (p.roomId && p.roomId !== b.roomId && placed.some((q) => q !== p && q.period === p.period && q.roomId === p.roomId && blockOf.get(q.lessonId) !== blockOf.get(p.lessonId)))
      violations.push("החדר שנבחר תפוס בשעה הזו.");
    if (p.teacherId && p.teacherId !== b.teacherId && input.unavailable.has(`${p.teacherId}:${p.period}`)) violations.push("המורה סימן/ה שאינו/ה זמין/ה בשעה הזו.");
  }
  if (violations.length) return { ok: false, errors: [...new Set(violations)].slice(0, 4) };
  for (const p of placed) {
    const b = original.get(p.lessonId)!;
    if (b.period === p.period && b.teacherId === p.teacherId && b.roomId === p.roomId) continue;
    await sql`update lessons set period = ${p.period}, teacher_id = ${p.teacherId}, room_id = ${p.roomId} where id = ${p.lessonId}`;
  }
  return { ok: true, message: "השינוי נשמר במערכת השבועית הקבועה." };
}

export async function toggleLock(lessonId: string) {
  await sql`update lessons set locked = not locked where id = ${lessonId}`;
}
