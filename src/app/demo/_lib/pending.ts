"use client";
// The simple approval flow of the demo: every lesson left without its teacher shows the algorithm's
// top recommended substitute right on the card, and one tap ("אישור") assigns it and makes it live
// for students, teachers and the substitute. Pure functions over the demo DB, so tests can drive them.
import { currentOrNextSchoolDay, dayIndex, nextSchoolDay, todayIL } from "@/lib/dates";
import { nextId, nowISO, type DB } from "./db";
import { applyDayEdit, classDivision, className, rankSubstitutes, subjectName, teacherName } from "./core";

export type Candidate = { teacherId: string; name: string; pills: string[]; score: number };
export type PendingLesson = {
  date: string; lessonId: string; period: number; classes: string; classIds: string[]; subject: string;
  absentId: string; absent: string; divisions: string[];
  recommended: Candidate | null; alternatives: Candidate[];
};

/** The day a fresh visit looks at: today if it is a school day, else the next one. */
export const demoDay = () => currentOrNextSchoolDay(todayIL());


const short = (g: string) => g.replace("פנוי/ה בשעה הזו", "פנוי").replace("מלמד/ת את אותו מקצוע", "אותו מקצוע").replace("מכיר/ה את הכיתה", "מכיר/ה את הכיתה").replace("מאותה חטיבה", "אותה חטיבה");

function candidatesFor(db: DB, date: string, lessonId: string): { recommended: Candidate | null; alternatives: Candidate[] } {
  const { candidates, blocked } = rankSubstitutes(db, date, lessonId);
  if (blocked) return { recommended: null, alternatives: [] };
  const ok = candidates.filter((c) => c.available).map((c) => ({
    teacherId: c.teacherId, name: c.name, score: c.score,
    pills: [...c.good.map(short), c.score >= 40 ? "התאמה גבוהה" : "התאמה טובה"],
  }));
  return { recommended: ok[0] ?? null, alternatives: ok.slice(1, 5) };
}

/** Lessons of absent teachers on a date that still have no substitute and were not cancelled. */
export function pendingLessons(db: DB, date: string): PendingLesson[] {
  const dow = dayIndex(date);
  const absences = db.absences.filter((a) => a.date === date && a.status === "active");
  if (!absences.length) return [];
  // only the LIVE (published) version counts: a draft is not visible to students yet
  const wv = db.versions.filter((v) => v.date === date && v.status === "published").sort((a, b) => b.id - a.id)[0];
  const daily = new Map(wv ? db.daily.filter((d) => d.versionId === wv.id).map((d) => [d.lessonId, d]) : []);
  const out = new Map<string, PendingLesson>();
  for (const a of absences) {
    for (const l of db.lessons) {
      if (!l.isActive || l.teacherId !== a.teacherId || l.day !== dow || l.period < a.periodFrom || l.period > a.periodTo) continue;
      const d = daily.get(l.id);
      // covered: a substitute (or someone else) teaches it, it moved, or it was cancelled
      if (d && !(d.teacherId === a.teacherId && d.status !== "cancelled")) continue;
      if (out.has(l.id)) continue;
      out.set(l.id, {
        date, lessonId: l.id, period: l.period,
        classes: [...new Set(l.classIds.map(className))].join(", "), classIds: [...l.classIds],
        subject: subjectName(l.subjectId), absentId: a.teacherId, absent: teacherName(db, a.teacherId) ?? "",
        divisions: [...new Set(l.classIds.map(classDivision))],
        ...candidatesFor(db, date, l.id),
      });
    }
  }
  return [...out.values()].sort((a, b) => a.period - b.period);
}

/** Dates from today on that have something waiting (for the default admin day and the badge). */
export function pendingDates(db: DB): string[] {
  const today = todayIL();
  const dates = [...new Set(db.absences.filter((a) => a.status === "active" && a.date >= today).map((a) => a.date))].sort();
  return dates.filter((d) => pendingLessons(db, d).length > 0);
}
export function pendingTotal(db: DB): number {
  return pendingDates(db).reduce((n, d) => n + pendingLessons(db, d).length, 0);
}
/** The admin day to open when no date was chosen: the first day with something waiting, else the demo day. */
export function defaultAdminDate(db: DB): string {
  return pendingDates(db)[0] ?? demoDay();
}

/**
 * Makes sure the date has a PUBLISHED version that mirrors what students see right now, so approving one
 * lesson reaches students immediately without publishing anything else (e.g. engine cancellations in a draft).
 */
function ensureLive(db: DB, date: string) {
  const pub = db.versions.find((v) => v.date === date && v.status === "published");
  if (pub) {
    // a newer draft would catch the edit instead of the live version: fold it away
    for (const v of db.versions) if (v.date === date && v.status === "draft" && v.id > pub.id) v.status = "superseded";
    return;
  }
  const at = nowISO();
  const id = nextId(db);
  db.versions.push({ id, date, status: "published", summary: {}, createdAt: at, updatedAt: at, publishedAt: at });
  const dow = dayIndex(date);
  for (const l of db.lessons) {
    if (l.day !== dow || !l.isActive) continue;
    db.daily.push({ versionId: id, lessonId: l.id, teacherId: l.teacherId, roomId: l.roomId, period: l.period, originalPeriod: l.period, status: "regular", explanation: "", note: null });
  }
  // a draft for this date is folded into the live version: it is no longer the working copy
  for (const v of db.versions) if (v.date === date && v.status === "draft") v.status = "superseded";
}

function alertStudents(db: DB, date: string, classIds: string[], title: string, body: string) {
  for (const cls of new Set(classIds)) {
    db.pushes.push({ id: nextId(db), to: `תלמידי ${className(cls)}`, role: "student", classId: cls, title, body, url: `/demo/student?day=${date}`, createdAt: nowISO(), date });
  }
}

export type ApproveResult = { ok: boolean; approved: number; classIds: string[]; names: string[]; error?: string };

/** One tap: assign the recommended (or chosen) substitute and make it live. */
export function approveSubstitute(db: DB, date: string, lessonId: string, teacherId?: string): ApproveResult {
  const item = pendingLessons(db, date).find((p) => p.lessonId === lessonId);
  if (!item) return { ok: false, approved: 0, classIds: [], names: [], error: "השיעור כבר טופל." };
  const pick = teacherId ?? item.recommended?.teacherId;
  if (!pick) return { ok: false, approved: 0, classIds: [], names: [], error: "לא נמצא מחליף פנוי לשיעור הזה." };
  ensureLive(db, date);
  const r = applyDayEdit(db, date, { kind: "substitute", lessonId, teacherId: pick });
  if (!r.ok) return { ok: false, approved: 0, classIds: [], names: [], error: r.errors.join(" ") };
  const name = teacherName(db, pick) ?? "";
  alertStudents(db, date, item.classIds, `שינוי במערכת: ${item.subject}, שעה ${item.period}`, `${name} יחליף/תחליף את ${item.absent}. המערכת שלכם כבר מעודכנת.`);
  return { ok: true, approved: 1, classIds: item.classIds, names: [name] };
}

/** Cancel a lesson instead of finding a substitute (kept under "עוד אפשרויות"). */
export function cancelPendingLesson(db: DB, date: string, lessonId: string): ApproveResult {
  const item = pendingLessons(db, date).find((p) => p.lessonId === lessonId);
  if (!item) return { ok: false, approved: 0, classIds: [], names: [], error: "השיעור כבר טופל." };
  ensureLive(db, date);
  const r = applyDayEdit(db, date, { kind: "cancel", lessonId });
  if (!r.ok) return { ok: false, approved: 0, classIds: [], names: [], error: r.errors.join(" ") };
  return { ok: true, approved: 1, classIds: item.classIds, names: [] };
}

/** "אשר את כל השינויים": approve the current recommendation of every pending lesson of the date. */
export function approveAll(db: DB, date: string): ApproveResult {
  const classIds: string[] = [], names: string[] = [];
  let approved = 0;
  // re-read after each approval: the next recommendation accounts for the substitute just assigned
  for (let guard = 0; guard < 60; guard++) {
    const next = pendingLessons(db, date).find((p) => p.recommended);
    if (!next) break;
    const r = approveSubstitute(db, date, next.lessonId);
    if (!r.ok) break;
    approved++; classIds.push(...r.classIds); names.push(...r.names);
  }
  return { ok: approved > 0, approved, classIds: [...new Set(classIds)], names };
}

/** "שלח דיווח הדגמה מהיר": a teacher who teaches the demo day reports sick for the whole day. */
export function simulateAbsence(db: DB): { date: string; teacherId: string; name: string } | null {
  const date = pendingDates(db).length ? nextSchoolDay(demoDay()) : demoDay();
  const dow = dayIndex(date);
  const absent = new Set(db.absences.filter((a) => a.date === date && a.status === "active").map((a) => a.teacherId));
  const count = (t: string, cls?: string) => db.lessons.filter((l) => l.isActive && l.day === dow && l.teacherId === t && (!cls || l.classIds.includes(cls))).length;
  const pool = db.teachers.filter((t) => t.active && !absent.has(t.id) && count(t.id) >= 2);
  const pick = pool.filter((t) => count(t.id, "cls_y2") > 0).sort((a, b) => count(b.id) - count(a.id))[0] ?? pool[0];
  if (!pick) return null;
  db.absences.push({ id: nextId(db), teacherId: pick.id, date, periodFrom: 0, periodTo: 10, reason: "sick", note: null, status: "active", createdAt: nowISO(), reported: true });
  return { date, teacherId: pick.id, name: pick.fullName };
}

// ── the guided journey (teacher reports -> admin approves -> student sees) ──
export type Guide = {
  kind: "reported" | "approved"; date: string; classId?: string; at: number;
  /** the page the popup belongs to (undefined for popups saved by an older version) */
  path?: string;
  /** the action navigates to another page: the first page it lands on becomes the popup's page */
  follow?: boolean;
};
const GKEY = "schoolflow-demo-guide";
// Fallback when sessionStorage is blocked (private mode / blocked site data): keep the guide in memory for this tab.
let memoryGuide: Guide | null = null;
let storageBlocked = false;
export function setGuide(g: Omit<Guide, "at"> | null) {
  const path = typeof window !== "undefined" ? window.location.pathname : undefined;
  memoryGuide = g ? { path, ...g, at: Date.now() } : null;
  try {
    if (g) sessionStorage.setItem(GKEY, JSON.stringify(memoryGuide));
    else sessionStorage.removeItem(GKEY);
    storageBlocked = false;
  } catch { storageBlocked = true; /* private mode: the in-memory copy is used */ }
  if (typeof window !== "undefined") window.dispatchEvent(new Event("demo-guide"));
}
export function readGuide(): Guide | null {
  let g: Guide | null = memoryGuide;
  if (!storageBlocked) {
    try {
      const raw = sessionStorage.getItem(GKEY);
      g = raw ? (JSON.parse(raw) as Guide) : null;
    } catch { storageBlocked = true; }
  }
  return g && Date.now() - g.at < 15 * 60_000 ? g : null;
}

// ── demo: a teacher who already reported (or whose lessons are already handled) on a date ──
/**
 * Can this teacher still demo an absence report on this date? False when they already have an active absence
 * on it, when they have no lessons that day, or when all their lessons that day are already covered.
 */
export function canDemoAbsence(db: DB, teacherId: string, date: string): boolean {
  const t = db.teachers.find((x) => x.id === teacherId && x.active);
  if (!t) return false;
  if (db.absences.some((a) => a.teacherId === teacherId && a.date === date && a.status === "active")) return false;
  const dow = dayIndex(date);
  const mine = db.lessons.filter((l) => l.isActive && l.teacherId === teacherId && l.day === dow);
  if (!mine.length) return false;
  const wv = db.versions.filter((v) => v.date === date && v.status === "published").sort((a, b) => b.id - a.id)[0];
  if (!wv) return true;
  return mine.some((l) => {
    const d = db.daily.find((x) => x.versionId === wv.id && x.lessonId === l.id);
    return !d || (d.teacherId === teacherId && d.status !== "cancelled");
  });
}

/** Another teacher who can still demo an absence on this date (prefers one who teaches the demo class י׳2). */
export function nextDemoTeacher(db: DB, date: string, except?: string | null): { id: string; name: string } | null {
  const dow = dayIndex(date);
  const count = (id: string, cls?: string) => db.lessons.filter((l) => l.isActive && l.day === dow && l.teacherId === id && (!cls || l.classIds.includes(cls))).length;
  const pool = db.teachers.filter((t) => t.active && t.id !== except && canDemoAbsence(db, t.id, date));
  pool.sort((a, b) => Number(count(b.id, "cls_y2") > 0) - Number(count(a.id, "cls_y2") > 0) || count(b.id) - count(a.id));
  return pool[0] ? { id: pool[0].id, name: pool[0].fullName } : null;
}

// ── absence reports the admin must see, even when they leave no lesson to approve ──
export type AbsenceReport = {
  id: number; teacherId: string; teacher: string; date: string; reason: string; createdAt: string;
  periodFrom: number; periodTo: number;
  /** lessons this teacher has on that day (weekly timetable) */
  lessons: number;
  /** of those, lessons still waiting for a substitute */
  waiting: number;
  /** of those, lessons already covered in the live version (substitute / cancelled / moved) */
  covered: number;
};
const REPORT_REASON: Record<string, string> = { sick: "מחלה", child_sick: "מחלת ילד/ה", reserve: "מילואים", other: "אחר", vacation: "יום בחירה" };
export const reportReason = (r: string) => REPORT_REASON[r] ?? r;

/**
 * Absences a teacher reported in this demo (today or later). The pending cards only list lessons that still
 * need a substitute, so a report on a day the teacher has no lessons, or whose lessons were already covered,
 * used to be invisible on the admin dashboard. These reports are listed explicitly.
 */
export function reportedAbsences(db: DB): AbsenceReport[] {
  const today = todayIL();
  return db.absences
    .filter((a) => a.reported && a.status === "active" && a.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .map((a) => {
      const dow = dayIndex(a.date);
      const mine = db.lessons.filter((l) => l.isActive && l.teacherId === a.teacherId && l.day === dow && l.period >= a.periodFrom && l.period <= a.periodTo);
      const waitingIds = new Set(pendingLessons(db, a.date).filter((p) => p.absentId === a.teacherId).map((p) => p.lessonId));
      const waiting = mine.filter((l) => waitingIds.has(l.id)).length;
      return {
        id: a.id, teacherId: a.teacherId, teacher: teacherName(db, a.teacherId) ?? "", date: a.date, reason: a.reason, createdAt: a.createdAt,
        periodFrom: a.periodFrom, periodTo: a.periodTo, lessons: mine.length, waiting, covered: mine.length - waiting,
      };
    });
}

/**
 * Called when the demo moves to another page. A popup stays only on the page it was made for (or, for a report
 * that moved the teacher to their home page, on that page); once the visitor goes elsewhere it is closed,
 * so it never covers buttons on the next screen.
 */
export function guideOnNavigate(pathname: string) {
  const g = readGuide();
  if (!g) return;
  if (g.path === undefined) { setGuide({ ...g, path: pathname }); return; }
  if (g.path === pathname) return;
  if (g.follow) {
    memoryGuide = { ...g, path: pathname, follow: false };
    try { if (!storageBlocked) sessionStorage.setItem(GKEY, JSON.stringify(memoryGuide)); } catch { storageBlocked = true; }
    return;
  }
  setGuide(null);
}
