"use client";
// A fresh demo world, built relative to the visitor's today with the REAL engine:
// a month of history (for the reports), today's published day with changes, a new absence that still needs
// handling, tomorrow's absences waiting for the engine, tests and requests waiting for approval.
import { addDays, currentOrNextSchoolDay, dayIndex, isSchoolDay, nextSchoolDay, todayIL } from "@/lib/dates";
import { emptyDB, nextId, type DB, type Reason } from "./db";
import { applyDayEdit, computeDraft, loadEngineInput, placedFromRows, publishVersion } from "./core";
import { packDetails } from "@/lib/eventMaterials";

/** An ISO timestamp for a wall-clock time in Israel on a date. */
export function atIL(date: string, hhmm: string) {
  const probe = new Date(`${date}T12:00:00Z`);
  const off = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", timeZoneName: "shortOffset" }).formatToParts(probe)
    .find((p) => p.type === "timeZoneName")?.value.replace("GMT", "") || "+2";
  const h = Number(off.split(":")[0]);
  return new Date(new Date(`${date}T${hhmm}:00Z`).getTime() - h * 3600_000).toISOString();
}

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const ABSENT_POOL = ["tch_orna", "tch_shira", "tch_alon", "tch_amit", "tch_hila", "tch_moshe", "tch_gil", "tch_tamar", "tch_ronit",
  "tch_dana", "tch_rachel", "tch_yossi", "tch_noa", "tch_avner", "tch_sigal", "tch_or", "tch_shahar", "tch_avi", "tch_ido", "tch_liat"];
const REASONS: Reason[] = ["sick", "sick", "sick", "child_sick", "reserve", "other"];

function absence(db: DB, teacherId: string, date: string, reason: Reason, createdAt: string, from = 0, to = 10, note: string | null = null) {
  db.absences.push({ id: nextId(db), teacherId, date, periodFrom: from, periodTo: to, reason, note, status: "active", createdAt });
}

/** Study material + practice attached to the seeded tests (packed into details, like the teacher form does). */
export const seededMathDetails = () => packDetails(
  "מחשבון מותר. להביא כלי כתיבה.",
  "נגזרות, פרק 4:\n• כללי גזירה: סכום, מכפלה ומנה\n• נגזרת של פונקציה מורכבת\n• משוואת המשיק לגרף הפונקציה\n• חקירת פונקציה: נקודות קיצון",
  "תרגילים 1–8 בעמוד 112 בספר\nדף תרגול מסכם: נגזרות ומשיקים\nתרגול מקוון: נגזרות | https://www.geogebra.org/",
);
export const seededLitDetails = () => packDetails("", "שירה עברית: ביאליק, רחל ולאה גולדברג. אמצעים אומנותיים ופרשנות.", "ניתוח שני שירים מהרשימה\nשאלות חזרה מהמחברת");

export function seedDB(): DB {
  const db = emptyDB();
  const today = todayIL();
  const T0 = currentOrNextSchoolDay(today);
  const T1 = nextSchoolDay(T0);
  const schoolDaysAfter = (d: string, n: number) => { let x = d; for (let i = 0; i < n; i++) { x = addDays(x, 1); while (!isSchoolDay(x) || dayIndex(x) === 5) x = addDays(x, 1); } return x; };

  // 1. a month of history: a few absences a day, computed by the engine and published the evening before
  for (let d = addDays(today, -31); d < today; d = addDays(d, 1)) {
    if (!isSchoolDay(d) || d >= T0) continue;
    const h = hash(d);
    const n = 1 + (h % 3);
    for (let i = 0; i < n; i++) {
      const t = ABSENT_POOL[(h >> (i * 3)) % ABSENT_POOL.length];
      if (db.absences.some((a) => a.date === d && a.teacherId === t)) continue;
      absence(db, t, d, REASONS[(h >> (i * 5)) % REASONS.length], atIL(addDays(d, -1), "19:40"));
    }
    const { versionId } = computeDraft(db, d, { deadlineMs: 40, at: atIL(addDays(d, -1), "20:05") });
    publishVersion(db, versionId, atIL(addDays(d, -1), "21:30"));
  }
  // old alerts would only be noise
  db.notifications = []; db.pushes = []; db.pushSent = [];

  // 2. today (or the next school day), built around class י׳2 so a student sees every kind of change:
  //    the first lesson cancelled (late start), a substitute, a room change, and a fresh absence still being handled.
  const day0 = dayIndex(T0);
  const y2 = db.lessons.filter((l) => l.day === day0 && l.classIds.includes("cls_y2") && !l.groupId).sort((a, b) => a.period - b.period);
  const first = y2[0];
  const A = first.teacherId!;
  const mid = y2.find((l) => l.period >= 2 && l.period <= 4 && l.teacherId !== A) ?? y2[1];
  const B = mid.teacherId!;
  const late = [...y2].reverse().find((l) => l.period >= 4 && l.teacherId !== A && l.teacherId !== B) ?? y2[y2.length - 1];
  const C = late.teacherId!;
  const roomL = y2.find((l) => l !== first && l !== mid && l !== late && l.period >= 2);
  absence(db, A, T0, "sick", atIL(addDays(T0, -1), "18:12"));
  absence(db, B, T0, "reserve", atIL(addDays(T0, -3), "09:30"), 0, 10, "מילואים, עד הודעה חדשה");
  // published the evening before (never "in the future": on a Saturday the next school day is tomorrow)
  const pubAt = new Date(Math.min(new Date(atIL(addDays(T0, -1), "21:30")).getTime(), Date.now() - 3 * 3600_000)).toISOString();
  const v0 = computeDraft(db, T0, { at: new Date(new Date(pubAt).getTime() - 80 * 60_000).toISOString() }).versionId;
  // the admin decided: no substitute for the first lesson, the class simply starts later
  applyDayEdit(db, T0, { kind: "cancel", lessonId: first.id });
  if (roomL) applyDayEdit(db, T0, { kind: "room", lessonId: roomL.id, roomId: "room_lib" });
  // one of the substitutions goes to a demo persona, so "the teacher" has an assignment to accept or decline
  const input = loadEngineInput(db, T0);
  const placed = placedFromRows(input, db.daily.filter((x) => x.versionId === v0).map((x) => ({ ...x })));
  const busy = new Set(placed.filter((p) => p.period !== null && p.teacherId).map((p) => `${p.teacherId}:${p.period}`));
  const personas = ["tch_michal", "tch_noa", "tch_orit", "tch_yael"].filter((t) => ![A, B, C].includes(t));
  outer: for (const t of personas)
    for (const p of placed)
      if ((p.originalTeacherId === A || p.originalTeacherId === B) && p.status === "substitute" && p.period !== null && !busy.has(`${t}:${p.period}`)) {
        if (applyDayEdit(db, T0, { kind: "substitute", lessonId: p.lessonId, teacherId: t }).ok) { db.featured.teacherId = t; break outer; }
      }
  publishVersion(db, v0, pubAt);

  // 3 + 4. a fresh demo starts clean: nothing waits for the admin. The visitor reports an absence
  //    themselves (as a teacher, or with "שלח דיווח הדגמה מהיר") and watches the recommendation pop in.

  // 5. tests, events and requests
  const ev = (o: Partial<DB["events"][number]>) => db.events.push({
    id: nextId(db), kind: "exam", title: "", details: null, date: T1, starts: null, ends: null, period: null, scope: "classes", targetIds: [],
    groupId: null, teacherId: null, room: null, requestedBy: null, status: "approved", adminNote: null, createdAt: atIL(addDays(today, -4), "10:00"), ...o,
  });
  const lessonAt = (cls: string, date: string, teacher: string) => db.lessons.find((l) => l.day === dayIndex(date) && l.classIds.includes(cls) && l.teacherId === teacher);
  const d2 = schoolDaysAfter(T0, 2), d3 = schoolDaysAfter(T0, 3), d5 = schoolDaysAfter(T0, 5), d7 = schoolDaysAfter(T0, 7);
  const mathY2 = lessonAt("cls_y2", d2, "tch_dana");
  ev({ kind: "exam", title: "מבחן במתמטיקה — נגזרות (פרק 4)", details: seededMathDetails(), date: d2, period: mathY2?.period ?? 2, targetIds: ["cls_y2"], teacherId: "tch_dana", requestedBy: "tch_dana" });
  ev({ kind: "assignment", title: "הגשת עבודה בהיסטוריה", date: d3, targetIds: ["cls_y1", "cls_y2"], teacherId: "tch_noa", requestedBy: "tch_noa" });
  ev({ kind: "event", title: "יום ספורט שכבתי", details: "להביא כובע ובקבוק מים", date: d5, scope: "grades", targetIds: ["grade_9"], room: "מגרש הספורט" });
  ev({ kind: "lesson", title: "תגבור במתמטיקה לקראת המבחן", date: d2, starts: "15:20", ends: "16:00", targetIds: ["cls_y2"], teacherId: "tch_yael", room: "חדר 22" });
  const litY2 = lessonAt("cls_y2", d7, "tch_michal");
  ev({ kind: "exam", title: "מבחן בספרות", details: seededLitDetails(), date: d7, period: litY2?.period ?? 4, targetIds: ["cls_y2"], teacherId: "tch_michal", requestedBy: "tch_michal", status: "approved", createdAt: new Date(Date.now() - 2 * 3600_000).toISOString() });

  // 6. a vacation day waiting for approval

  db.pushes = [];
  return db;
}
