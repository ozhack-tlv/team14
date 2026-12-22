"use client";
// The teacher's actions (src/app/teacher/actions.ts + task-actions.ts), line by line on the demo database.
// Each returns where the real server action redirects to (or an error for the test form), so the pages behave the same.
import { addDays, currentOrNextSchoolDay, dayIndex, formatShort, isSchoolDay, nextSchoolDay, schoolYear, todayIL } from "@/lib/dates";
import { DECLINE_REASONS } from "@/lib/substitution";
import { EVENT_KINDS, TEACHER_KINDS, type EventKind } from "@/lib/eventKinds";
import { mutate, nextId, nowISO, type DB, type Reason } from "@/app/demo/_lib/store";
import { notifyAdmins, subjectName, teacherName } from "@/app/demo/_lib/core";
import { canDemoAbsence, setGuide } from "@/app/demo/_lib/pending";
import { BELLS } from "@/app/demo/_lib/school";
import { classNames, myGroups } from "./_data";
import { packDetails } from "@/lib/eventMaterials";
import { CLASSES } from "@/app/demo/_lib/school";

const LOGIN = "/demo/teacher/login";
const REASONS = ["sick", "child_sick", "reserve", "other"] as const;
/** The "session": who is signed in on this device. */
const me = (db: DB) => (db.me.teacherId ? { uid: db.me.teacherId, name: teacherName(db, db.me.teacherId) ?? "" } : null);
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");

// A teacher can only report/cancel for THEMSELVES.
export function reportAbsence(fd: FormData): string {
  return mutate((db) => {
    const u = me(db);
    if (!u) return LOGIN;
    const when = String(fd.get("when"));
    const reason = String(fd.get("reason"));
    const keep = new URLSearchParams();
    for (const k of ["when", "date", "days", "hours", "from", "to", "reason", "open"]) { const v = fd.get(k); if (typeof v === "string" && v) keep.set(k, v.slice(0, 20)); }
    const fail = (code: string) => `/demo/teacher/absence?error=${code}&${keep.toString()}`;
    if (!REASONS.includes(reason as (typeof REASONS)[number])) return fail("reason");
    const note = str(fd, "note").trim().slice(0, 300) || null;
    if (reason === "other" && (note ?? "").length < 2) return fail("note");
    const start = when === "today" ? currentOrNextSchoolDay() : when === "tomorrow" ? nextSchoolDay() : str(fd, "date");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || Number.isNaN(Date.parse(start))) return fail("date");
    if (start < todayIL()) return fail("past");
    if (!isSchoolDay(start)) return fail("noschool");
    const days = Math.min(30, Math.max(1, Number(fd.get("days") ?? 1) || 1));
    const openEnded = reason === "reserve" && fd.get("open") === "on";
    const count = openEnded ? 10 : days; // open-ended: active for the next 10 school days, renew when needed

    let from = 0, to = 10;
    if (fd.get("hours") === "range") {
      from = Number(fd.get("from")); to = Number(fd.get("to"));
      if (!(Number.isInteger(from) && Number.isInteger(to) && from >= 0 && to <= 10 && from <= to)) return fail("hours");
    }
    const dates: string[] = [];
    for (let d = start, n = 0; n < count && dates.length < 60; d = addDays(d, 1)) {
      if (!isSchoolDay(d)) continue;
      dates.push(d); n++;
    }
    const createdAt = nowISO();
    // already reported (or already handled) for this day: don't replace it with a report the admin has nothing to approve
    if (dates.length && !canDemoAbsence(db, u.uid, dates[0])
        && (db.absences.some((a) => a.teacherId === u.uid && a.date === dates[0] && a.status === "active")
          || db.lessons.some((l) => l.isActive && l.teacherId === u.uid && l.day === dayIndex(dates[0]))))
      return fail("already");
    for (const date of dates) {
      for (const a of db.absences) if (a.teacherId === u.uid && a.date === date && a.status === "active") a.status = "cancelled";
      db.absences.push({ id: nextId(db), teacherId: u.uid, date, periodFrom: from, periodTo: to, reason: reason as Reason, note, status: "active", createdAt, reported: true });
    }
    const REASON_HE: Record<string, string> = { sick: "מחלה", child_sick: "מחלת ילד/ה", reserve: "מילואים", other: "אחר" };
    if (dates.length)
      notifyAdmins(db, `דיווח היעדרות: ${u.name}`, `${REASON_HE[reason] ?? reason}, ${formatShort(dates[0])}${dates.length > 1 ? ` עד ${formatShort(dates[dates.length - 1])}` : ""}${from > 0 || to < 10 ? `, שעות ${from}–${to}` : ""}`);
    const late = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()) >= "20:00" && dates[0] === nextSchoolDay();
    if (dates.length) setGuide({ kind: "reported", date: dates[0], follow: true });
    return late ? "/demo/teacher?reported=late" : "/demo/teacher?reported=1";
  });
}

export function cancelAbsence(id: number) {
  mutate((db) => {
    const u = me(db);
    if (!u || !Number.isInteger(id)) return;
    const a = db.absences.find((x) => x.id === id && x.teacherId === u.uid && x.status === "active");
    if (!a) return;
    a.status = "cancelled";
    // the admin may already have arranged a substitute: tell them the teacher is coming after all
    if (a.date >= todayIL())
      notifyAdmins(db, `ביטול היעדרות: ${u.name}`, `${u.name} מגיע/ה בכל זאת ב־${formatShort(a.date)}. אם שובץ מחליף, אפשר להחזיר את השיעור בלוח הבקרה.`);
  });
}

// Availability: periods in which the teacher can NOT be scheduled (never auto-assigned there).
export function saveAvailability(fd: FormData): string {
  return mutate((db) => {
    const u = me(db);
    if (!u) return LOGIN;
    const blocked = fd.getAll("blocked").map(String).filter((v) => /^[0-5]:([0-9]|10)$/.test(v));
    db.unavailability = db.unavailability.filter((x) => x.teacherId !== u.uid);
    for (const v of new Set(blocked)) { const [day, period] = v.split(":").map(Number); db.unavailability.push({ teacherId: u.uid, day, period }); }
    return "/demo/teacher/availability?saved=1";
  });
}

export function markNotificationsRead() {
  mutate((db) => {
    const u = me(db);
    if (!u) return;
    const at = nowISO();
    for (const n of db.notifications) if (n.teacherId === u.uid && !n.readAt) n.readAt = at;
  });
}

// Two "choice" vacation days per school year, requested at least 7 days ahead.
export function requestVacation(fd: FormData): string {
  return mutate((db) => {
    const u = me(db);
    if (!u) return LOGIN;
    const date = str(fd, "date");
    const go = (e: string) => `/demo/teacher/vacation?${e}`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isSchoolDay(date)) return go("err=" + encodeURIComponent("תאריך לא תקין."));
    if (date < addDays(todayIL(), 7)) return go("err=" + encodeURIComponent("צריך לבקש לפחות שבוע מראש."));
    const y = schoolYear(date);
    const n = db.vacations.filter((v) => v.teacherId === u.uid && (v.status === "pending" || v.status === "approved") && v.date >= y.from && v.date <= y.to).length;
    if (n >= 2) return go("err=" + encodeURIComponent("כבר ניצלת את שני ימי הבחירה של השנה."));
    if (db.vacations.some((v) => v.teacherId === u.uid && v.date === date && (v.status === "pending" || v.status === "approved")))
      return go("err=" + encodeURIComponent("כבר ביקשת את התאריך הזה."));
    db.vacations.push({ id: nextId(db), teacherId: u.uid, date, status: "pending", createdAt: nowISO() });
    notifyAdmins(db, `בקשת יום בחירה: ${u.name}`, `התאריך: ${formatShort(date)}. מחכה לאישור בעמוד המורים.`);
    return go("msg=" + encodeURIComponent("הבקשה נשלחה להנהלה."));
  });
}

export function cancelVacation(id: number) {
  mutate((db) => {
    const u = me(db);
    if (!u || !Number.isInteger(id)) return;
    const r = db.vacations.find((v) => v.id === id && v.teacherId === u.uid && (v.status === "pending" || v.status === "approved") && v.date >= addDays(todayIL(), 1));
    if (!r) return;
    r.status = "cancelled";
    for (const a of db.absences) if (a.teacherId === u.uid && a.date === r.date && a.reason === "vacation" && a.status === "active") a.status = "cancelled";
  });
}

// The teacher cannot take a substitution: the admin is told why and picks someone else.
export function declineSubstitution(fd: FormData): string {
  return mutate((db) => {
    const u = me(db);
    if (!u) return LOGIN;
    const lessonId = str(fd, "lessonId"), date = str(fd, "date"), reason = str(fd, "reason");
    const note = str(fd, "note").trim().slice(0, 400);
    const go = (q: string) => `/demo/teacher?${q}`;
    if (!/^les_[a-z0-9_]+$/.test(lessonId) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !DECLINE_REASONS.includes(reason)) return go("declineErr=" + encodeURIComponent("הפרטים לא תקינים."));
    if (note.length < 3) return go("declineErr=" + encodeURIComponent("צריך להסביר למה אי אפשר, כדי שההנהלה תוכל למצוא מחליף אחר."));
    const versions = new Set(db.versions.filter((v) => v.date === date && (v.status === "published" || v.status === "draft")).map((v) => v.id));
    const row = db.daily.find((d) => versions.has(d.versionId) && d.lessonId === lessonId && d.teacherId === u.uid && d.status === "substitute" && d.period !== null);
    const l = db.lessons.find((x) => x.id === lessonId);
    if (!row || !l) return go("declineErr=" + encodeURIComponent("מילוי המקום הזה כבר לא משויך אליך."));
    const subject = subjectName(l.subjectId), classes = classNames(l.classIds);
    if (!db.declines.some((x) => x.teacherId === u.uid && x.lessonId === lessonId && x.date === date && x.status === "open"))
      db.declines.push({ id: nextId(db), teacherId: u.uid, lessonId, date, period: row.period!, subject, classNames: classes, reason, note, status: "open", createdAt: nowISO() });
    notifyAdmins(db, "מורה לא יכול/ה למלא מקום: " + u.name, `${subject} ${classes}, שעה ${row.period}, ${date.split("-").reverse().join(".")}. סיבה: ${reason}. ${note}`);
    return go("declined=1");
  });
}

// Back from open-ended reserve duty: cancel the remaining reserve days from the given date on.
export function returnFromReserve(fd: FormData): string {
  return mutate((db) => {
    const u = me(db);
    if (!u) return LOGIN;
    const from = str(fd, "from");
    const date = /^\d{4}-\d{2}-\d{2}$/.test(from) && from >= todayIL() ? from : todayIL();
    const back = db.absences.filter((a) => a.teacherId === u.uid && a.reason === "reserve" && a.status === "active" && a.date >= date);
    for (const a of back) a.status = "cancelled";
    if (back.length) notifyAdmins(db, `חזרה ממילואים: ${u.name}`, `${u.name} חוזר/ת ללמד מ־${formatShort(date)}. אם שובצו מחליפים, אפשר להחזיר את השיעורים בלוח הבקרה.`);
    return "/demo/teacher?returned=1";
  });
}

// Permanent timetable changes go through the admin: the teacher sends a request, the admin applies it.
export function requestTimetableChange(fd: FormData): string {
  return mutate((db) => {
    const u = me(db);
    if (!u) return LOGIN;
    const day = Number(fd.get("day")), period = Number(fd.get("period"));
    const text = str(fd, "text").trim().slice(0, 300);
    if (!(Number.isInteger(day) && day >= 0 && day <= 5 && Number.isInteger(period) && period >= 1 && period <= 10))
      return "/demo/teacher/week?reqErr=" + encodeURIComponent("יום או שעה לא תקינים.");
    if (text.length < 5) return "/demo/teacher/week?reqErr=" + encodeURIComponent("כתבו בקצרה מה צריך לשנות.");
    const days = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי"];
    notifyAdmins(db, "בקשת שינוי קבוע: " + u.name, `יום ${days[day]}, שעה ${period}: ${text}`);
    return "/demo/teacher/week?requested=1";
  });
}

// ── task-actions.ts ───────────────────────────────────────
export type TaskResult = { error: string } | { url: string };

/** A teacher asks to add a test / assignment / other for one of THEIR groups. It waits for the admin. */
export function requestTask(fd: FormData): TaskResult {
  return mutate((db): TaskResult => {
    const u = me(db);
    if (!u) return { url: LOGIN };
    const kind = String(fd.get("kind"));
    if (!TEACHER_KINDS.includes(kind as (typeof TEACHER_KINDS)[number])) return { error: "בחרו מה מוסיפים: מבחן, עבודה להגשה או אחר." };
    const what = str(fd, "what").trim().slice(0, 60);
    if (kind === "other" && what.length < 2) return { error: "כתבו בקצרה מה זה, למשל \"בוחן קצר\" או \"הצגת פרויקט\"." };

    const g = myGroups(db, u.uid).find((x) => x.id === str(fd, "group"));
    if (!g) return { error: "בחרו קבוצה מהקבוצות שלך." };

    const date = str(fd, "date");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return { error: kind === "assignment" ? "בחרו תאריך הגשה." : "בחרו תאריך." };
    if (date < todayIL()) return { error: "התאריך כבר עבר. בחרו היום או תאריך עתידי." };
    if (date > addDays(todayIL(), 365)) return { error: "אפשר לבקש עד שנה קדימה." };
    if (!isSchoolDay(date)) return { error: "בשבת אין לימודים. בחרו יום אחר." };

    const periodRaw = kind === "assignment" ? "" : str(fd, "period");
    const period = periodRaw === "" ? null : Number(periodRaw);
    let starts: string | null = null, ends: string | null = null;
    if (period !== null) {
      const b = BELLS.find((x) => x.period === period);
      if (!Number.isInteger(period) || !b) return { error: "בחרו שעה מהרשימה." };
      starts = b.starts.slice(0, 5); ends = b.ends.slice(0, 5);
    }

    const title = kind === "other" ? `${what} (${g.subject})` : g.subject;
    const details = packDetails(str(fd, "details").slice(0, 300), str(fd, "material").slice(0, 800), str(fd, "practice").slice(0, 800));
    // a whole-class "group" is stored as the class itself (no group), so every student of the class sees it
    const same = (e: DB["events"][number]) => g.groupId ? e.groupId === g.groupId
      : e.groupId === null && e.targetIds.join() === g.classIds.join() && (e.title === g.subject || e.title.endsWith(`(${g.subject})`));
    if (db.events.some((e) => e.requestedBy === u.uid && same(e) && e.date === date && e.kind === kind && (e.status === "pending" || e.status === "approved")))
      return { error: "כבר שלחת בקשה כזו לקבוצה הזו באותו יום. אפשר לבטל אותה למטה ולשלוח חדשה." };

    db.events.push({
      id: nextId(db), kind: kind as EventKind, title, details, date, starts, ends, period, scope: "classes", targetIds: g.classIds,
      groupId: g.groupId, teacherId: u.uid, room: null, requestedBy: u.uid,
      // Demo only: the guided try-out has no separate approval step for tests, so the new test / event is
      // published right away and the class gets a (simulated) alert. The real site still waits for the admin.
      status: "approved", adminNote: null, createdAt: nowISO(),
    });
    const kindText = EVENT_KINDS[kind as EventKind].text;
    for (const cls of g.classIds) {
      const name = CLASSES.find((c) => c.id === cls)?.name ?? cls;
      db.pushes.push({ id: nextId(db), to: `תלמידי ${name}`, role: "student", classId: cls, title: `חדש במערכת: ${kindText}`,
        body: `${title}, ${formatShort(date)}. לחצו עליו במערכת כדי לראות את החומר והתרגולים.`, url: `/demo/student?day=${date}`, createdAt: nowISO(), date });
    }
    return { url: "/demo/teacher/tasks?sent=1" };
  });
}

/** The teacher withdraws their own request (pending or already approved). */
export function cancelTask(id: number): string {
  return mutate((db) => {
    const u = me(db);
    if (!u) return LOGIN;
    const e = db.events.find((x) => x.id === id && x.requestedBy === u.uid && (x.status === "pending" || x.status === "approved"));
    if (e) e.status = "cancelled";
    return "/demo/teacher/tasks?removed=1";
  });
}

/** Demo sign-in: no password, just pick who you are. */
export function signIn(teacherId: string) {
  mutate((db) => { if (db.teachers.some((t) => t.id === teacherId && t.active)) db.me.teacherId = teacherId; });
}
