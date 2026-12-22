"use client";
// The demo's "database": the same tables as the real Postgres, kept in the visitor's browser (localStorage).
// Nothing reaches the server, so any number of people can use /demo at the same time.
import { useSyncExternalStore } from "react";
import type { DivisionId, DivisionPolicy, LessonStatus } from "@/lib/engine/types";
import type { EventKind } from "@/lib/eventKinds";
import { TEACHERS, WEEKLY_LESSONS, type Teacher, type WeeklyLesson } from "./school";
import { seededLitDetails, seededMathDetails } from "./seed";
import { todayIL } from "@/lib/dates";

export type Reason = "sick" | "child_sick" | "reserve" | "other" | "vacation";
export type Absence = { id: number; teacherId: string; date: string; periodFrom: number; periodTo: number; reason: Reason; note: string | null; status: "active" | "cancelled"; createdAt: string; reported?: boolean };
export type Version = {
  id: number; date: string; status: "draft" | "published" | "superseded";
  summary: { violations?: number; cancelled?: number; moved?: number; substituted?: number; absencesLessons?: number; windowsAvoided?: number; computeMs?: number; method?: string };
  createdAt: string; updatedAt: string; publishedAt: string | null;
};
export type Daily = { versionId: number; lessonId: string; teacherId: string | null; roomId: string | null; period: number | null; originalPeriod: number; status: LessonStatus; explanation: string; note: string | null };
export type Unresolved = { versionId: number; lessonId: string | null; description: string };
export type Notification = { id: number; teacherId: string; title: string; body: string; createdAt: string; readAt: string | null };
export type Decline = { id: number; teacherId: string; lessonId: string; date: string; period: number; subject: string; classNames: string; reason: string; note: string; status: "open" | "handled"; createdAt: string };
export type Vacation = { id: number; teacherId: string; date: string; status: "pending" | "approved" | "rejected" | "cancelled"; createdAt: string };
export type SchoolEvent = {
  id: number; kind: EventKind; title: string; details: string | null; date: string; starts: string | null; ends: string | null; period: number | null;
  scope: "school" | "grades" | "classes"; targetIds: string[]; groupId: string | null; teacherId: string | null; room: string | null;
  requestedBy: string | null; status: "pending" | "approved" | "rejected" | "cancelled"; adminNote: string | null; createdAt: string;
};
/** A simulated phone alert (the real site sends Web Push). */
export type Push = { id: number; to: string; role: "student" | "teacher" | "admin"; teacherId?: string; classId?: string; title: string; body: string; url: string; createdAt: string; date?: string };
/** The school day (YYYY-MM-DD) a student alert is about. Alerts saved before this existed carry it in their url (?day=...). */
export function pushDate(p: Pick<Push, "date" | "url">): string | null {
  if (p.date && /^\d{4}-\d{2}-\d{2}$/.test(p.date)) return p.date;
  const m = /[?&]day=(\d{4}-\d{2}-\d{2})/.exec(p.url ?? "");
  return m ? m[1] : null;
}

export type DB = {
  v: number;
  seq: number;
  lessons: WeeklyLesson[];
  teachers: Teacher[];
  policies: Record<DivisionId, DivisionPolicy & { updatedAt: string }>;
  unavailability: { teacherId: string; day: number; period: number }[];
  absences: Absence[];
  versions: Version[];
  daily: Daily[];
  unresolved: Unresolved[];
  notifications: Notification[];
  declines: Decline[];
  vacations: Vacation[];
  events: SchoolEvent[];
  pushes: Push[];
  /** "date:lessonId" cancellations already announced to students */
  pushSent: string[];
  /** who the visitor is right now (the real site keeps this in cookies) */
  me: { classId: string | null; groups: string[] | null; teacherId: string | null; admin: boolean };
  /** the teacher who has a substitution waiting today (suggested first on the demo login) */
  featured: { teacherId: string | null };
  /** the calendar day (YYYY-MM-DD, Israel) this demo world was built for */
  seededOn?: string;
};

const KEY = "schoolflow-demo-db-v3";
const VERSION = 2;

export function emptyDB(): DB {
  return {
    v: VERSION, seq: 1,
    lessons: structuredClone(WEEKLY_LESSONS),
    teachers: structuredClone(TEACHERS),
    policies: {
      middle: { allowSubstitution: true, allowEarlyRelease: false, allowLateStart: false, maxPeriod: 8, updatedAt: new Date().toISOString() },
      high: { allowSubstitution: true, allowEarlyRelease: true, allowLateStart: true, maxPeriod: 8, updatedAt: new Date().toISOString() },
    },
    unavailability: [], absences: [], versions: [], daily: [], unresolved: [], notifications: [], declines: [], vacations: [], events: [],
    pushes: [], pushSent: [],
    me: { classId: null, groups: null, teacherId: null, admin: false },
    featured: { teacherId: null },
  };
}

export const nextId = (db: DB) => db.seq++;
export const nowISO = () => new Date().toISOString();

// ── the store ──────────────────────────────────────────────
let current: DB | null = null;
const listeners = new Set<() => void>();
let seedFn: (() => DB) | null = null;

/** Set once by the provider: builds a fresh demo world (see seed.ts). */
export function setSeed(fn: () => DB) { seedFn = fn; }

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const db = JSON.parse(raw) as DB;
      // built for another day (or before the day was saved): start today's demo fresh
      if (db && db.v === VERSION && db.seededOn === todayIL() && isComplete(db)) { upgradeSaved(db); return db; }
    }
  } catch { /* a broken save = a fresh demo */ }
  const db = freshDB();
  save(db);
  return db;
}
function freshDB(): DB {
  const db = seedFn ? seedFn() : emptyDB();
  db.seededOn = todayIL();
  return db;
}
/** A saved demo must have all of its tables (a partial/corrupt save is rebuilt instead of crashing a page). */
function isComplete(db: DB): boolean {
  return [db.lessons, db.teachers, db.absences, db.versions, db.daily, db.unresolved, db.notifications,
    db.declines, db.vacations, db.events].every(Array.isArray) && !!db.me && !!db.policies;
}
/**
 * Saved demos from before study material / practice existed: give the two seeded tests their material,
 * without resetting anything the visitor did (no storage version bump).
 */
function upgradeSaved(db: DB) {
  for (const e of db.events ?? []) {
    if (e.title === "מבחן במתמטיקה" && e.details === "פרקים 1–3, מחשבון מותר" && e.teacherId === "tch_dana") {
      e.title = "מבחן במתמטיקה — נגזרות (פרק 4)"; e.details = seededMathDetails();
    } else if (e.title === "מבחן בספרות" && e.details === "שירה עברית" && e.teacherId === "tch_michal") {
      e.details = seededLitDetails();
    }
  }
}

function save(db: DB) {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* storage full: keep it in memory */ }
}

export function getDB(): DB {
  if (!current) current = load();
  return current;
}

/** Change the demo database. `fn` gets a private copy and may change it freely (like a transaction). */
export function mutate<T>(fn: (db: DB) => T): T {
  const db = structuredClone(getDB());
  const out = fn(db);
  current = db;
  save(db);
  listeners.forEach((l) => l());
  return out;
}

export function resetDemo() {
  current = freshDB();
  save(current);
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

/** The demo database, or null during the server render / first paint (then the page shows a skeleton). */
export function useDB(): DB | null {
  return useSyncExternalStore(subscribe, getDB, () => null);
}
