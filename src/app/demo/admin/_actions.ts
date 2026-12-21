"use client";
// The real admin server actions (src/app/admin/actions.ts, people-actions.ts, event-actions.ts),
// ported to the demo database. Each returns the URL the real action redirects to (or nothing when it only refreshes).
import type { DivisionId } from "@/lib/engine/types";
import type { Edit, WeeklyEdit } from "@/lib/schedule/edit";
import { isSchoolDay, todayIL } from "@/lib/dates";
import { ADMIN_KINDS, EVENT_KINDS, isTime, type EventKind } from "@/lib/eventKinds";
import { mutate, nextId, nowISO, type DB } from "@/app/demo/_lib/store";
import { applyDayEdit, applyWeeklyEdit, computeDraft, notify, publishVersion, toggleLock } from "@/app/demo/_lib/core";
import { CLASSES, GRADES, PRINCIPAL, USERS } from "@/app/demo/_lib/school";

const A = "/demo/admin";
const validDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && isSchoolDay(d);
const ddmm = (date: string) => date.split("-").reverse().join(".").slice(0, 5);

// ── what the real app keeps in app_users / teacher_divisions for teachers added in the demo ──
export type Extra = { divisions: Record<string, DivisionId[]>; admins: Record<string, boolean>; mustChange: string[] };
type DBX = DB & { adminExtra?: Extra };
const EMPTY: Extra = { divisions: {}, admins: {}, mustChange: [] };
export const readExtra = (db: DB): Extra => (db as DBX).adminExtra ?? EMPTY;
const extra = (db: DB): Extra => ((db as DBX).adminExtra ??= { divisions: {}, admins: {}, mustChange: [] });
export const isAdminUser = (db: DB, teacherId: string) => readExtra(db).admins[teacherId] ?? USERS.some((u) => u.teacherId === teacherId && u.isAdmin);

// ── actions.ts ─────────────────────────────────────────────
export function recompute(fd: FormData) {
  const date = String(fd.get("date"));
  if (!validDate(date)) return A;
  return mutate((db) => {
    // Never replace an existing draft or published day: manual edits would be lost.
    if (db.versions.some((v) => v.date === date && (v.status === "draft" || v.status === "published"))) return `${A}?date=${date}`;
    computeDraft(db, date);
    return `${A}?date=${date}&computed=1`;
  });
}

export function publish(fd: FormData) {
  const date = String(fd.get("date"));
  const res = mutate((db) => publishVersion(db, Number(fd.get("version"))));
  const back = String(fd.get("back") ?? "");
  if (back.startsWith(`${A}/schedules?`)) {
    const u = new URLSearchParams(back.split("?")[1]);
    u.delete("msg"); u.delete("err");
    u.set(res.ok ? "msg" : "err", res.ok ? "המערכת פורסמה לתלמידים ולמורים." : res.error);
    return `${A}/schedules?${u.toString()}`;
  }
  return `${A}?date=${date}${res.ok ? "&published=1" : "&error=" + encodeURIComponent(res.error)}`;
}

export function savePolicy(fd: FormData) {
  const division = String(fd.get("division"));
  if (division !== "middle" && division !== "high") return;
  const on = (k: string) => fd.get(k) === "on";
  const maxPeriod = Math.min(10, Math.max(1, Number(fd.get("max_period")) || 7));
  mutate((db) => {
    db.policies[division] = { allowSubstitution: on("sub"), allowEarlyRelease: on("early"), allowLateStart: on("late"), maxPeriod, updatedAt: nowISO() };
  });
  return `${A}/settings?saved=1`;
}

function backUrl(raw: string, key: "msg" | "err", value: string) {
  const safe = raw.startsWith(`${A}/`) ? raw : `${A}/schedules`;
  const u = new URL(safe, "http://x");
  u.searchParams.delete("msg"); u.searchParams.delete("err");
  u.searchParams.set(key, value);
  return u.pathname + u.search;
}

export function editLessonAction(fd: FormData) {
  const back = String(fd.get("back") ?? "");
  const op = String(fd.get("op"));
  const scope = fd.get("scope") === "weekly" ? "weekly" : "day";
  const date = String(fd.get("date") ?? "");
  const lessonId = String(fd.get("lessonId") ?? "");
  const withId = String(fd.get("withLessonId") ?? "");
  const teacherId = String(fd.get("teacherId") ?? "");
  const roomRaw = String(fd.get("roomId") ?? "");
  const period = Number(fd.get("period"));
  const fail = (m: string) => backUrl(back, "err", m);
  if (!lessonId.startsWith("les_")) return fail("שיעור לא תקין.");
  if (scope === "day" && !validDate(date)) return fail("תאריך לא תקין.");
  if (op === "lock") { mutate((db) => toggleLock(db, lessonId)); return backUrl(back, "msg", "מצב הנעילה עודכן."); }

  const result = mutate((db) => {
    if (scope === "weekly") {
      let e: WeeklyEdit | null = null;
      if (op === "teacher" && teacherId.startsWith("tch_")) e = { kind: "teacher", lessonId, teacherId };
      else if (op === "room") e = { kind: "room", lessonId, roomId: roomRaw.startsWith("room_") ? roomRaw : null };
      else if (op === "move" && period >= 1 && period <= 10) e = { kind: "move", lessonId, period };
      else if (op === "swap" && withId.startsWith("les_")) e = { kind: "swap", lessonId, withLessonId: withId };
      if (!e) return { ok: false as const, errors: ["פעולה זו אינה זמינה כשינוי קבוע."] };
      return applyWeeklyEdit(db, e);
    }
    let e: Edit | null = null;
    if ((op === "substitute" || op === "teacher") && teacherId.startsWith("tch_")) e = { kind: "substitute", lessonId, teacherId };
    else if (op === "room") e = { kind: "room", lessonId, roomId: roomRaw.startsWith("room_") ? roomRaw : null };
    else if (op === "move" && period >= 1 && period <= 10) e = { kind: "move", lessonId, period };
    else if (op === "swap" && withId.startsWith("les_")) e = { kind: "swap", lessonId, withLessonId: withId };
    else if (op === "cancel") e = { kind: "cancel", lessonId };
    else if (op === "restore") e = { kind: "restore", lessonId };
    else if (op === "note") e = { kind: "note", lessonId, note: String(fd.get("note") ?? "") };
    if (!e) return { ok: false as const, errors: ["פעולה לא תקינה."] };
    return applyDayEdit(db, date, e);
  });
  if (!result.ok) return backUrl(back, "err", result.errors.join(" "));
  return backUrl(back, "msg", result.message);
}

/** Drag & drop (desktop): move one lesson to another period for the shown date. */
export function moveLessonDnD(date: string, lessonId: string, period: number): { ok: boolean; message: string } {
  if (!validDate(date) || !lessonId.startsWith("les_") || !(period >= 1 && period <= 10)) return { ok: false, message: "בקשה לא תקינה." };
  const r = mutate((db) => applyDayEdit(db, date, { kind: "move", lessonId, period }));
  return r.ok ? { ok: true, message: r.message } : { ok: false, message: r.errors.join(" ") };
}

// ── people-actions.ts ──────────────────────────────────────
const back = (path: string, key: "msg" | "err", v: string) => `${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(v)}`;
const isTeacher = (db: DB, id: string) => db.teachers.some((t) => t.id === id && t.id !== PRINCIPAL.id);

export function createTeacher(fd: FormData) {
  const name = String(fd.get("name") ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (name.length < 3) return back(`${A}/teachers`, "err", "יש להזין שם מלא.");
  const divisions = fd.getAll("division").map(String).filter((d): d is DivisionId => d === "middle" || d === "high");
  if (!divisions.length) return back(`${A}/teachers`, "err", "יש לבחור לפחות חטיבה אחת.");
  return mutate((db) => {
    const usernames = [...USERS.map((u) => u.username), ...db.teachers.map((t) => t.fullName)];
    if (usernames.includes(name)) return back(`${A}/teachers`, "err", "כבר קיים משתמש עם השם הזה. הוסיפו תו מבדיל לשם.");
    const id = `tch_new${nextId(db)}`;
    db.teachers.push({ id, fullName: name, active: true, sickDaysAllowed: 18 });
    const x = extra(db);
    x.divisions[id] = divisions;
    x.mustChange.push(id);
    return back(`${A}/teachers`, "msg", `נוצר חשבון ל${name}. סיסמה ראשונית: admin ואחריו השם ללא רווחים.`);
  });
}

export function resetTeacherPassword(fd: FormData) {
  const id = String(fd.get("teacherId"));
  return mutate((db) => {
    if (!isTeacher(db, id)) return;
    const x = extra(db);
    if (!x.mustChange.includes(id)) x.mustChange.push(id);
    const username = USERS.find((u) => u.teacherId === id)?.username ?? db.teachers.find((t) => t.id === id)!.fullName;
    return back(`${A}/teachers`, "msg", `הסיסמה של ${username} אופסה לסיסמה הראשונית. בכניסה הבאה תתבקש לבחור סיסמה חדשה.`);
  });
}

export function toggleTeacherActive(fd: FormData) {
  const id = String(fd.get("teacherId"));
  if (id === PRINCIPAL.id) return back(`${A}/teachers`, "err", "אי אפשר להשבית את החשבון שלך.");
  mutate((db) => {
    const t = db.teachers.find((x) => x.id === id);
    if (t && isTeacher(db, id)) t.active = !t.active;
  });
}

export function toggleAdminRole(fd: FormData) {
  const id = String(fd.get("teacherId"));
  return mutate((db) => {
    if (!isTeacher(db, id)) return;
    const now = isAdminUser(db, id);
    if (now) {
      const admins = 1 + db.teachers.filter((t) => t.id !== PRINCIPAL.id && isAdminUser(db, t.id)).length;
      if (admins <= 1) return back(`${A}/teachers`, "err", "חייב להישאר לפחות מנהל אחד.");
      if (id === PRINCIPAL.id) return back(`${A}/teachers`, "err", "אי אפשר להסיר הרשאת ניהול מעצמך.");
    }
    extra(db).admins[id] = !now;
  });
}

export function adminReportAbsence(fd: FormData) {
  const teacherId = String(fd.get("teacherId"));
  const date = String(fd.get("date"));
  const reason = String(fd.get("reason"));
  const all = fd.get("hours") !== "range";
  const from = all ? 0 : Number(fd.get("from"));
  const to = all ? 10 : Number(fd.get("to"));
  return mutate((db) => {
    if (!isTeacher(db, teacherId) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !isSchoolDay(date) || !["sick", "child_sick", "reserve", "other"].includes(reason) || !(from >= 0 && to <= 10 && from <= to))
      return back(`${A}/absences`, "err", "פרטי ההיעדרות לא תקינים.");
    for (const a of db.absences) if (a.teacherId === teacherId && a.date === date && a.status === "active") a.status = "cancelled";
    db.absences.push({ id: nextId(db), teacherId, date, periodFrom: from, periodTo: to, reason: reason as "sick", note: null, status: "active", createdAt: nowISO() });
    return back(`${A}/absences?date=${date}`, "msg", "ההיעדרות נרשמה. השיעורים שלה מופיעים בלוח הבקרה תחת \"דורש טיפול\".");
  });
}

export function cancelAbsenceAdmin(fd: FormData) {
  const id = Number(fd.get("id"));
  if (Number.isInteger(id)) mutate((db) => { const a = db.absences.find((x) => x.id === id); if (a) a.status = "cancelled"; });
}

export function setSickDays(fd: FormData) {
  const id = String(fd.get("teacherId"));
  const n = Number(fd.get("days"));
  return mutate((db) => {
    if (!isTeacher(db, id) || !Number.isFinite(n) || n < 0 || n > 365) return back(`${A}/teachers`, "err", "מספר ימי המחלה לא תקין.");
    db.teachers.find((t) => t.id === id)!.sickDaysAllowed = Math.round(n * 2) / 2;
    return back(`${A}/teachers`, "msg", "ימי המחלה עודכנו.");
  });
}

export function decideVacation(fd: FormData) {
  const id = Number(fd.get("id"));
  const approve = fd.get("approve") === "1";
  if (!Number.isInteger(id)) return;
  return mutate((db) => {
    const r = db.vacations.find((v) => v.id === id && v.status === "pending");
    if (!r) return back(`${A}/teachers`, "err", "הבקשה כבר טופלה.");
    r.status = approve ? "approved" : "rejected";
    if (approve) {
      for (const a of db.absences) if (a.teacherId === r.teacherId && a.date === r.date && a.status === "active") a.status = "cancelled";
      db.absences.push({ id: nextId(db), teacherId: r.teacherId, date: r.date, periodFrom: 0, periodTo: 10, reason: "vacation", note: "יום בחירה", status: "active", createdAt: nowISO() });
    }
    notify(db, r.teacherId, approve ? "יום הבחירה אושר" : "בקשת יום הבחירה נדחתה", "התאריך: " + r.date);
    return back(`${A}/teachers`, "msg", approve ? "הבקשה אושרה והיעדרות נרשמה." : "הבקשה נדחתה.");
  });
}

export function markDeclineHandled(fd: FormData) {
  const id = Number(fd.get("id"));
  if (Number.isInteger(id)) mutate((db) => { const d = db.declines.find((x) => x.id === id); if (d) d.status = "handled"; });
}

// ── event-actions.ts ───────────────────────────────────────
const text = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);
const backTo = (fd: FormData) => { const b = String(fd.get("back") ?? ""); return b.startsWith(A) ? b : `${A}/events`; };

/** The admin adds an extra lesson or an event, at any time of day. Visible to students right away. */
export function addEvent(fd: FormData): { error: string } | string {
  const kind = String(fd.get("kind"));
  if (!ADMIN_KINDS.includes(kind as (typeof ADMIN_KINDS)[number])) return { error: "בחרו אם זה שיעור או אירוע." };
  const title = text(fd, "title", 80);
  if (title.length < 2) return { error: "כתבו שם קצר, למשל \"תגבור במתמטיקה\" או \"טקס\"." };
  const date = String(fd.get("date"));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return { error: "בחרו תאריך." };
  if (date < todayIL()) return { error: "התאריך כבר עבר. בחרו היום או תאריך עתידי." };
  if (!isSchoolDay(date)) return { error: "בשבת אין לימודים. בחרו יום אחר." };

  const allDay = kind === "event" && fd.get("allday") === "on";
  const starts = allDay ? null : String(fd.get("starts") ?? "");
  const ends = allDay ? null : String(fd.get("ends") ?? "");
  if (!allDay) {
    if (!isTime(starts!) || !isTime(ends!)) return { error: kind === "lesson" ? "לשיעור צריך שעת התחלה ושעת סיום." : "בחרו שעת התחלה ושעת סיום, או סמנו \"כל היום\"." };
    if (ends! <= starts!) return { error: "שעת הסיום צריכה להיות אחרי שעת ההתחלה." };
  }

  const scope = String(fd.get("scope"));
  if (!["school", "grades", "classes"].includes(scope)) return { error: "בחרו למי זה מיועד." };
  const picked = fd.getAll("t").map(String);
  const targets = scope === "school" ? [] : scope === "grades" ? GRADES.filter((g) => picked.includes(g.id)).map((g) => g.id) : CLASSES.filter((c) => picked.includes(c.id)).map((c) => c.id);
  if (scope !== "school" && targets.length === 0) return { error: scope === "grades" ? "סמנו לפחות שכבה אחת." : "סמנו לפחות כיתה אחת." };

  const teacherRaw = String(fd.get("teacher") ?? "");
  const room = text(fd, "room", 40);
  const details = text(fd, "details", 300);
  mutate((db) => {
    const teacher = db.teachers.find((t) => t.id === teacherRaw && t.active);
    db.events.push({
      id: nextId(db), kind: kind as EventKind, title, details, date, starts, ends, period: null, scope: scope as "school", targetIds: targets,
      groupId: null, teacherId: teacher?.id ?? null, room, requestedBy: null, status: "approved", adminNote: null, createdAt: nowISO(),
    });
  });
  // Keep the same class picked for the next addition, so it never silently falls back to "the whole school".
  const keepClass = scope === "classes" && targets.length === 1 ? `&class=${targets[0]}` : "";
  return back(`${A}/events?date=${date}${keepClass}`, "msg", `${EVENT_KINDS[kind as EventKind].text} "${title}" נוסף, והתלמידים כבר רואים אותו.`);
}

/** Approve or reject a teacher's request (test / assignment / other). The teacher gets an update. */
export function decideEvent(fd: FormData) {
  const id = Number(fd.get("id"));
  const approve = fd.get("approve") === "1";
  const note = text(fd, "note", 200);
  const to = backTo(fd);
  if (!Number.isInteger(id)) return to;
  return mutate((db) => {
    const r = db.events.find((e) => e.id === id && e.status === "pending");
    if (!r) return back(to, "err", "הבקשה כבר טופלה.");
    r.status = approve ? "approved" : "rejected"; r.adminNote = note;
    const what = `${EVENT_KINDS[r.kind].text}: ${r.title}, ${ddmm(r.date)}`;
    if (r.requestedBy) notify(db, r.requestedBy, approve ? "הבקשה אושרה ונוספה למערכת" : "הבקשה לא אושרה", what + (note ? `. ${note}` : ""));
    return back(to, "msg", approve ? `אושר. ${what} מופיע עכשיו אצל התלמידים.` : "הבקשה נדחתה והמורה קיבל/ה עדכון.");
  });
}

/** Remove a lesson / event / approved test from the timetable. */
export function removeEvent(fd: FormData) {
  const id = Number(fd.get("id"));
  const to = backTo(fd);
  if (!Number.isInteger(id)) return to;
  mutate((db) => {
    const r = db.events.find((e) => e.id === id && (e.status === "approved" || e.status === "pending"));
    if (!r) return;
    r.status = "cancelled";
    if (r.requestedBy) notify(db, r.requestedBy, "ההנהלה הסירה פריט מהמערכת", `${EVENT_KINDS[r.kind].text}: ${r.title}, ${ddmm(r.date)}`);
  });
  return back(to, "msg", "הוסר מהמערכת.");
}
