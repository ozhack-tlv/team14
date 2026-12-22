"use client";
// The real server logic (src/lib/schedule/*, src/lib/events.ts), ported line by line to run on the demo database.
// The engine and the validator are the REAL ones (src/lib/engine), imported as-is.
import { solve } from "@/lib/engine/engine";
import { buildBlocks } from "@/lib/engine/blocks";
import { validate } from "@/lib/engine/validator";
import type { DivisionId, EngineInput, Lesson, Placed } from "@/lib/engine/types";
import type { Edit, EditResult, WeeklyEdit } from "@/lib/schedule/edit";
import type { BoardLesson, Candidate } from "@/lib/schedule/board";
import type { DayLesson, ViewRow } from "@/lib/schedule/run";
import { MANUAL_PREFIX } from "@/lib/schedule/dashboard";
import type { DayEvent } from "@/lib/eventKinds";
import { addDays, dayIndex, formatShort, todayIL, weekdayName } from "@/lib/dates";
import { dayLabel, studentAlert, type AlertLesson } from "@/lib/pushText";
import { nextId, nowISO, type DB, type Daily } from "./db";
import { CLASSES, GRADES, ROOMS, STUDY_GROUPS, SUBJECTS, TEACHER_DIVISIONS, TEACHER_SUBJECTS, USERS, type WeeklyLesson } from "./school";

// ── lookups ────────────────────────────────────────────────
export const subjectName = (id: string) => SUBJECTS.find((s) => s.id === id)?.name ?? id;
export const roomName = (id: string | null) => (id ? ROOMS.find((r) => r.id === id)?.name ?? id : null);
export const className = (id: string) => CLASSES.find((c) => c.id === id)?.name ?? id;
export const classDivision = (id: string): DivisionId => GRADES.find((g) => g.id === CLASSES.find((c) => c.id === id)?.gradeId)?.divisionId ?? "middle";
export const teacherName = (db: DB, id: string | null) => (id ? db.teachers.find((t) => t.id === id)?.fullName ?? id : null);
export const groupKind = (id: string | null) => (id ? STUDY_GROUPS.find((g) => g.id === id)?.kind ?? null : null);
export const isAdminTeacher = (id: string) => USERS.some((u) => u.teacherId === id && u.isAdmin);
const byName = (a: string, b: string) => a.localeCompare(b, "he");
const ddmm = (date: string) => date.split("-").reverse().join(".");

// ── notifications (in-app list + simulated phone alert) ────
export function notify(db: DB, teacherId: string | null, title: string, body: string) {
  if (!teacherId) return;
  const createdAt = nowISO();
  db.notifications.push({ id: nextId(db), teacherId, title, body, createdAt, readAt: null });
  const admin = USERS.find((u) => u.teacherId === teacherId)?.role === "admin";
  db.pushes.push({ id: nextId(db), to: teacherName(db, teacherId) ?? "", role: admin ? "admin" : "teacher", teacherId, title, body, url: admin ? "/demo/admin" : "/demo/teacher/notifications", createdAt });
}
/** Real: insert into notifications ... from app_users where is_admin. */
export function notifyAdmins(db: DB, title: string, body: string) {
  for (const u of USERS.filter((x) => x.isAdmin)) notify(db, u.teacherId, title, body);
}

// ── load.ts ────────────────────────────────────────────────
export type HypotheticalAbsence = { teacherId: string; from: number; to: number };
export function loadEngineInput(db: DB, date: string, hypothetical?: HypotheticalAbsence[]): EngineInput {
  const day = dayIndex(date);
  const lessons = db.lessons.filter((l) => l.day === day && l.isActive).sort((a, b) => (a.id < b.id ? -1 : 1));
  const absent = new Set<string>();
  const ranges = hypothetical
    ? hypothetical.map((h) => ({ t: h.teacherId, from: h.from, to: h.to }))
    : db.absences.filter((a) => a.date === date && a.status === "active").map((a) => ({ t: a.teacherId, from: a.periodFrom, to: a.periodTo }));
  for (const r of ranges) for (let p = r.from; p <= r.to; p++) absent.add(`${r.t}:${p}`);
  const active = db.teachers.filter((t) => t.active).sort((a, b) => (a.id < b.id ? -1 : 1));
  const cd = Object.fromEntries(CLASSES.map((c) => [c.id, classDivision(c.id)])) as Record<string, DivisionId>;
  return {
    lessons: lessons.map((l): Lesson => ({
      id: l.id, classIds: l.classIds, divisionIds: [...new Set(l.classIds.map((c) => cd[c]))], teacherId: l.teacherId,
      subjectId: l.subjectId, subjectName: subjectName(l.subjectId), roomId: l.roomId, period: l.period, locked: l.locked,
    })),
    policies: { middle: db.policies.middle, high: db.policies.high },
    absent,
    unavailable: new Set(db.unavailability.filter((u) => u.day === day).map((u) => `${u.teacherId}:${u.period}`)),
    externalBusy: new Set(),
    teacherDivisions: TEACHER_DIVISIONS,
    teacherSubjects: TEACHER_SUBJECTS,
    teacherNames: Object.fromEntries(active.map((t) => [t.id, t.fullName])),
    classNames: Object.fromEntries(CLASSES.map((c) => [c.id, c.name])),
    classDivision: cd,
    activeTeachers: active.map((t) => t.id),
  };
}

// ── run.ts ─────────────────────────────────────────────────
/** Computes a DRAFT version for the date with the real engine. The weekly timetable is never touched. */
export function computeDraft(db: DB, date: string, opts: { optimize?: boolean; deadlineMs?: number; at?: string } = {}) {
  const input = loadEngineInput(db, date);
  const result = solve(opts.optimize === false ? { ...input, deadlineMs: 0 } : { ...input, deadlineMs: opts.deadlineMs ?? 1500 });
  for (const v of db.versions) if (v.date === date && v.status === "draft") v.status = "superseded";
  const at = opts.at ?? nowISO();
  const id = nextId(db);
  db.versions.push({ id, date, status: "draft", summary: { ...result.stats, violations: result.violations.length }, createdAt: at, updatedAt: at, publishedAt: null });
  for (const p of result.placed)
    db.daily.push({ versionId: id, lessonId: p.lessonId, teacherId: p.teacherId, roomId: p.roomId, period: p.period, originalPeriod: p.originalPeriod, status: p.status, explanation: p.explanation, note: null });
  for (const u of result.unresolved) db.unresolved.push({ versionId: id, lessonId: u.lessonId, description: u.description });
  return { versionId: id, result };
}

/** Publishes a draft only if it has no validation violations. */
export function publishVersion(db: DB, versionId: number, at = nowISO()): { ok: true } | { ok: false; error: string } {
  const v = db.versions.find((x) => x.id === versionId && x.status === "draft");
  if (!v) return { ok: false, error: "הגרסה לא נמצאה או שכבר פורסמה" };
  if ((v.summary.violations ?? 0) > 0) return { ok: false, error: "לא ניתן לפרסם גרסה שנכשלה בבדיקת תקינות" };
  for (const x of db.versions) if (x.date === v.date && x.status === "published") x.status = "superseded";
  v.status = "published"; v.publishedAt = at; v.updatedAt = at;
  // tell every teacher whose lessons changed
  const changed = db.daily.filter((d) => d.versionId === versionId && d.status !== "regular");
  const teachers = new Set<string>();
  for (const d of changed) {
    if (d.teacherId) teachers.add(d.teacherId);
    const t = lessonById(db, d.lessonId)?.teacherId;
    if (t) teachers.add(t);
  }
  for (const t of teachers) notify(db, t, `עודכנה מערכת השעות ל-${ddmm(v.date).slice(0, 5)}`, "יש שינוי במערכת שלך. פרטים בדף הבית.");
  alertCancellations(db, v.date);
  return { ok: true };
}

export const lessonById = (db: DB, id: string) => db.lessons.find((l) => l.id === id);

/** Rows of a stored version (draft or published) for the admin. */
export function versionRows(db: DB, versionId: number): ViewRow[] {
  return db.daily.filter((d) => d.versionId === versionId).flatMap((d) => {
    const l = lessonById(db, d.lessonId);
    if (!l) return [];
    const classIds = [...l.classIds].sort((a, b) => byName(className(a), className(b)));
    return [{
      lessonId: d.lessonId, subject: subjectName(l.subjectId), classIds, classNames: classIds.map(className),
      divisionIds: [...new Set(classIds.map(classDivision))], originalPeriod: d.originalPeriod, period: d.period,
      teacher: teacherName(db, d.teacherId), originalTeacher: teacherName(db, l.teacherId), room: roomName(d.roomId),
      status: d.status, explanation: d.explanation, roomChanged: d.roomId !== l.roomId, note: d.note,
    }];
  });
}

/** What a class sees on a date: the published version if any, else the regular timetable. */
export function classDay(db: DB, classId: string, date: string, dayIdx: number) {
  const v = db.versions.find((x) => x.date === date && x.status === "published");
  const mine = (l: WeeklyLesson | undefined) => !!l && l.classIds.includes(classId);
  const published = v ? db.daily.filter((d) => d.versionId === v.id && mine(lessonById(db, d.lessonId))) : [];
  const lessons: DayLesson[] = published.length
    ? published.map((d) => {
        const l = lessonById(db, d.lessonId)!;
        return {
          period: d.period, originalPeriod: d.originalPeriod, subject: subjectName(l.subjectId), teacher: teacherName(db, d.teacherId),
          room: roomName(d.roomId), status: d.status, groupId: l.groupId, kind: groupKind(l.groupId), note: d.note, roomChanged: d.roomId !== l.roomId,
        };
      })
    : db.lessons.filter((l) => l.day === dayIdx && l.isActive && l.classIds.includes(classId)).map((l) => ({
        period: l.period, originalPeriod: l.period, subject: subjectName(l.subjectId), teacher: teacherName(db, l.teacherId),
        room: roomName(l.roomId), status: "regular" as const, groupId: l.groupId, kind: groupKind(l.groupId), note: null,
      }));
  return { lessons, published: published.length > 0, external: [] as { period: number; subject: string }[] };
}

// ── events.ts ──────────────────────────────────────────────
export function classEvents(db: DB, classId: string, gradeId: string, dates: string[]): DayEvent[] {
  return db.events
    .filter((e) => e.status === "approved" && dates.includes(e.date) &&
      (e.scope === "school" || (e.scope === "grades" && e.targetIds.includes(gradeId)) || (e.scope === "classes" && e.targetIds.includes(classId))))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.starts ?? "").localeCompare(b.starts ?? "") || a.id - b.id)
    .map((e) => ({
      id: e.id, date: e.date, kind: e.kind, title: e.title, details: e.details ?? "", starts: e.starts, ends: e.ends, period: e.period,
      room: e.room ?? "", teacher: teacherName(db, e.teacherId), groupId: e.groupId, groupKind: groupKind(e.groupId),
    }));
}
export function targetText(scope: string, ids: string[], names: Map<string, string>) {
  if (scope === "school") return "כל בית הספר";
  const list = ids.map((id) => names.get(id) ?? id);
  return (scope === "grades" ? "שכבות " : "") + (list.length > 6 ? `${list.slice(0, 6).join(", ")} ועוד ${list.length - 6}` : list.join(", "));
}

// ── edit.ts ────────────────────────────────────────────────
/** The version being edited for a date: the published one (changes apply immediately) or a draft. */
export function ensureWorkingVersion(db: DB, date: string): { id: number; status: "draft" | "published" } {
  const v = db.versions.filter((x) => x.date === date && (x.status === "published" || x.status === "draft")).sort((a, b) => b.id - a.id)[0];
  if (v) return { id: v.id, status: v.status as "draft" | "published" };
  const { versionId } = computeDraft(db, date, { optimize: false });
  return { id: versionId, status: "draft" };
}

type DRow = { lessonId: string; teacherId: string | null; roomId: string | null; period: number | null; originalPeriod: number; status: Placed["status"]; note: string | null };
const loadRows = (db: DB, versionId: number): DRow[] =>
  db.daily.filter((d) => d.versionId === versionId).map((d) => ({ lessonId: d.lessonId, teacherId: d.teacherId, roomId: d.roomId, period: d.period, originalPeriod: d.originalPeriod, status: d.status, note: d.note }));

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

/** Applies a ONE-DAY edit to the working version, after the independent validator approves it. */
export function applyDayEdit(db: DB, date: string, edit: Edit): EditResult {
  const wv = ensureWorkingVersion(db, date);
  const input = loadEngineInput(db, date);
  const rows = loadRows(db, wv.id);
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

  // refuse only problems this edit CREATES (same rule as the real edit.ts)
  const already = new Set(validate(input, [...original.values()]).map((v) => v.message));
  const violations = validate(input, placed).map((v) => v.message).filter((m) => !already.has(m));
  const { blockOf } = buildBlocks(input.lessons);
  for (const p of placed) {
    const before = original.get(p.lessonId)!;
    if (p.roomId && p.period !== null && p.roomId !== before.roomId &&
        placed.some((q) => q !== p && q.period === p.period && q.roomId === p.roomId && blockOf.get(q.lessonId) !== blockOf.get(p.lessonId)))
      violations.push("החדר שנבחר תפוס בשעה הזו.");
  }
  if (violations.length) return { ok: false, errors: [...new Set(violations)].slice(0, 4) };

  const at = nowISO();
  for (const p of placed) {
    const b = original.get(p.lessonId)!;
    if (p.lessonId !== edit.lessonId && b.period === p.period && b.teacherId === p.teacherId && b.roomId === p.roomId && b.status === p.status && b.explanation === p.explanation) continue;
    const text = edit.kind === "note" ? p.explanation : `${MANUAL_PREFIX} על ידי ההנהלה: ${message}`;
    let row = db.daily.find((d) => d.versionId === wv.id && d.lessonId === p.lessonId);
    if (!row) { row = { versionId: wv.id, lessonId: p.lessonId, teacherId: null, roomId: null, period: null, originalPeriod: p.originalPeriod, status: "regular", explanation: "", note: null } as Daily; db.daily.push(row); }
    Object.assign(row, { teacherId: p.teacherId, roomId: p.roomId, period: p.period, status: p.status, note: edit.kind === "note" ? p.explanation : null, explanation: text });
  }
  const v = db.versions.find((x) => x.id === wv.id);
  if (v) v.updatedAt = at;
  if (edit.kind === "substitute")
    notify(db, edit.teacherId, `שובצת כמחליף/ה ב${lessonName}`, `שעה ${t.period} בתאריך ${ddmm(date)}.`);
  if (wv.status === "published" && edit.kind !== "note")
    notify(db, t.originalTeacherId, "עודכנה מערכת השעות שלך", `${message} (${ddmm(date)})`);
  const before = original.get(edit.lessonId)!;
  if (before.status === "substitute" && before.teacherId && before.teacherId !== t.teacherId)
    notify(db, before.teacherId, `בוטל השיבוץ שלך כמחליף/ה ב${lessonName}`, `שעה ${before.period} בתאריך ${ddmm(date)}. אין צורך להגיע.`);
  else if (before.status === "substitute" && t.teacherId === before.teacherId && t.period !== null && t.period !== before.period)
    notify(db, t.teacherId, `מילוי המקום שלך הועבר לשעה ${t.period}`, `${lessonName}, במקום שעה ${before.period}, בתאריך ${ddmm(date)}.`);
  if (wv.status === "published") alertCancellations(db, date);
  return { ok: true, message };
}

/** Next calendar date that falls on the given weekday (0 = Sunday). */
export function dateForDay(day: number) {
  let d = todayIL();
  while (dayIndex(d) !== day) d = addDays(d, 1);
  return d;
}

/** Applies a PERMANENT change to the weekly timetable (validated against the regular day). */
export function applyWeeklyEdit(db: DB, edit: WeeklyEdit): EditResult {
  const row = db.lessons.find((l) => l.id === edit.lessonId && l.isActive);
  if (!row) return { ok: false, errors: ["השיעור לא נמצא."] };
  const input = loadEngineInput(db, dateForDay(row.day), []);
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
    const l = db.lessons.find((x) => x.id === p.lessonId)!;
    l.period = p.period!; l.teacherId = p.teacherId; l.roomId = p.roomId;
  }
  return { ok: true, message: "השינוי נשמר במערכת השבועית הקבועה." };
}

export function toggleLock(db: DB, lessonId: string) {
  const l = db.lessons.find((x) => x.id === lessonId);
  if (l) l.locked = !l.locked;
}

// ── board.ts ───────────────────────────────────────────────
/** All lessons of one date (working version if there is one, else the regular timetable) or of the whole week. */
export function boardLessons(db: DB, opts: { date?: string; week?: boolean }): { lessons: BoardLesson[]; version: "published" | "draft" | "regular"; versionId?: number } {
  const day = opts.date ? dayIndex(opts.date) : -1;
  const toLesson = (l: WeeklyLesson): BoardLesson => {
    const classIds = [...l.classIds].sort((a, b) => byName(className(a), className(b)));
    return {
      lessonId: l.id, day: l.day, subject: subjectName(l.subjectId), classIds, classNames: classIds.map(className), divisionIds: [...new Set(classIds.map(classDivision))],
      teacherId: l.teacherId, teacher: teacherName(db, l.teacherId), originalTeacher: teacherName(db, l.teacherId), originalTeacherId: l.teacherId,
      roomId: l.roomId, originalRoomId: l.roomId, room: roomName(l.roomId), period: l.period, originalPeriod: l.period, status: "regular",
      note: null, locked: l.locked, groupId: l.groupId, kind: groupKind(l.groupId),
    };
  };
  const lessons = db.lessons.filter((l) => l.isActive && (opts.week || l.day === day)).map(toLesson);
  if (opts.week || !opts.date) return { lessons, version: "regular" };
  const v = db.versions.filter((x) => x.date === opts.date && (x.status === "published" || x.status === "draft")).sort((a, b) => b.id - a.id)[0];
  if (!v) return { lessons, version: "regular" };
  const byId = new Map(db.daily.filter((d) => d.versionId === v.id).map((d) => [d.lessonId, d]));
  for (const l of lessons) {
    const d = byId.get(l.lessonId);
    if (!d) continue;
    l.period = d.period; l.teacherId = d.teacherId; l.teacher = teacherName(db, d.teacherId);
    l.roomId = d.roomId; l.room = roomName(d.roomId); l.status = d.status; l.note = d.note || null;
    l.manual = d.explanation.startsWith(MANUAL_PREFIX);
  }
  return { lessons, version: v.status as "published" | "draft", versionId: v.id };
}

/** Rule-based ranking of substitute teachers for one lesson on one date. No AI. */
export function rankSubstitutes(db: DB, date: string, lessonId: string): { candidates: Candidate[]; blocked: string | null } {
  const wv = db.versions.filter((x) => x.date === date && (x.status === "published" || x.status === "draft")).sort((a, b) => b.id - a.id)[0];
  const input = loadEngineInput(db, date);
  const rows = wv ? loadRows(db, wv.id) : [];
  const placed = placedFromRows(input, rows);
  const lesson = placed.find((p) => p.lessonId === lessonId);
  if (!lesson) return { candidates: [], blocked: "השיעור לא נמצא." };
  const period = lesson.period ?? lesson.originalPeriod;
  const notAllowed = lesson.divisionIds.find((d) => !input.policies[d].allowSubstitution);
  const blocked = notAllowed ? `מילוי מקום אינו מותר לפי המדיניות של ${notAllowed === "middle" ? "חטיבת הביניים" : "החטיבה העליונה"}. ההנהלה יכולה לשנות זאת בהגדרות המדיניות.` : null;
  const knows = new Set(db.lessons.filter((l) => l.teacherId && l.classIds.some((c) => lesson.classIds.includes(c))).map((l) => l.teacherId!));
  const load = new Map<string, number>();
  if (wv) for (const d of db.daily) if (d.versionId === wv.id && d.status === "substitute" && d.teacherId) load.set(d.teacherId, (load.get(d.teacherId) ?? 0) + 1);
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

// ── push.ts (simulated) ────────────────────────────────────
/** Students: one alert per class for cancellations that are live (published), and for announced ones that were undone. */
export function alertCancellations(db: DB, date: string) {
  const today = todayIL();
  if (date < today) return;
  const v = db.versions.filter((x) => x.date === date && x.status === "published").sort((a, b) => b.id - a.id)[0];
  if (!v) return;
  const rows = db.daily.filter((d) => d.versionId === v.id);
  const cancelled = rows.filter((d) => d.status === "cancelled").map((d) => d.lessonId);
  const sent = new Set(db.pushSent.filter((k) => k.startsWith(date + ":")).map((k) => k.slice(date.length + 1)));
  const fresh = cancelled.filter((id) => !sent.has(id));
  const undone = [...sent].filter((id) => !cancelled.includes(id));
  if (!fresh.length && !undone.length) return;
  db.pushSent = [...db.pushSent.filter((k) => !undone.some((u) => k === `${date}:${u}`)), ...fresh.map((id) => `${date}:${id}`)];
  const info = (id: string): AlertLesson | null => {
    const l = lessonById(db, id);
    if (!l) return null;
    return { lessonId: id, period: l.period, subject: subjectName(l.subjectId), classIds: l.classIds, groupId: l.groupId, wholeClass: !l.groupId, nowPeriod: rows.find((d) => d.lessonId === id)?.period ?? null };
  };
  const c = fresh.map(info).filter((x): x is AlertLesson => !!x);
  const r = undone.map(info).filter((x): x is AlertLesson => !!x);
  const label = dayLabel(date, today, addDays(today, 1), weekdayName(date), formatShort(date));
  for (const cls of CLASSES) {
    const msg = studentAlert(label, c.filter((l) => l.classIds.includes(cls.id)), r.filter((l) => l.classIds.includes(cls.id)));
    if (msg) db.pushes.push({ id: nextId(db), to: `תלמידי ${cls.name}`, role: "student", classId: cls.id, ...msg, url: `/demo/student?day=${date}`, createdAt: nowISO(), date });
  }
}
