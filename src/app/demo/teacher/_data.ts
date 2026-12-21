"use client";
// The teacher area's reads (the SQL of src/app/teacher/*), on the demo database.
import { dayIndex, schoolYear, todayIL } from "@/lib/dates";
import type { LessonStatus } from "@/lib/engine/types";
import type { DB } from "@/app/demo/_lib/store";
import { className, roomName, subjectName, teacherName } from "@/app/demo/_lib/core";
import { CLASSES, STUDY_GROUPS, STUDY_GROUP_CLASSES, TEACHER_DIVISIONS } from "@/app/demo/_lib/school";

const byHe = (a: string, b: string) => a.localeCompare(b, "he");
/** "order by c.class_number": the school's class order. */
const classOrder = (a: string, b: string) => CLASSES.findIndex((c) => c.id === a) - CLASSES.findIndex((c) => c.id === b);
/** string_agg(distinct c.name, ', ' order by c.name) */
export const classNames = (ids: string[]) => [...new Set(ids.map(className))].sort(byHe).join(", ");

// ── home ──────────────────────────────────────────────────
export type SubRow = { date: string; vstatus: "published" | "draft"; lessonId: string; period: number; subject: string; originalTeacher: string | null; classes: string; room: string | null; declined: boolean };

/** Substitutions assigned to the teacher from today on (per date: the published version, else the newest draft). */
export function mySubs(db: DB, uid: string): SubRow[] {
  const today = todayIL();
  const out: SubRow[] = [];
  const dates = [...new Set(db.versions.filter((v) => v.date >= today && (v.status === "published" || v.status === "draft")).map((v) => v.date))];
  for (const date of dates) {
    const v = db.versions
      .filter((x) => x.date === date && (x.status === "published" || x.status === "draft"))
      .sort((a, b) => Number(b.status === "published") - Number(a.status === "published") || b.id - a.id)[0];
    for (const d of db.daily) {
      if (d.versionId !== v.id || d.teacherId !== uid || d.status !== "substitute" || d.period === null) continue;
      const l = db.lessons.find((x) => x.id === d.lessonId);
      if (!l) continue;
      out.push({
        date, vstatus: v.status as "published" | "draft", lessonId: d.lessonId, period: d.period, subject: subjectName(l.subjectId),
        originalTeacher: teacherName(db, l.teacherId), classes: classNames(l.classIds), room: roomName(d.roomId ?? l.roomId),
        declined: db.declines.some((x) => x.teacherId === uid && x.lessonId === d.lessonId && x.date === date && x.status === "open"),
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.period - b.period);
}

export type DayRow = { period: number; status: LessonStatus; subject: string; classes: string; room: string | null; isSubstitute: boolean };

/** The teacher's lessons on a date: the published version if there is one, else the weekly timetable. */
export function myDay(db: DB, uid: string, date: string): DayRow[] {
  const v = db.versions.find((x) => x.date === date && x.status === "published");
  const daily = new Map(v ? db.daily.filter((d) => d.versionId === v.id).map((d) => [d.lessonId, d]) : []);
  return db.lessons
    .filter((l) => l.day === dayIndex(date) && l.isActive)
    .filter((l) => {
      const d = daily.get(l.id);
      return d ? d.teacherId === uid || (l.teacherId === uid && d.status === "cancelled") : l.teacherId === uid;
    })
    .map((l) => {
      const d = daily.get(l.id);
      return {
        period: d?.period ?? l.period, status: d?.status ?? "regular", subject: subjectName(l.subjectId), classes: classNames(l.classIds),
        room: roomName(l.roomId), isSubstitute: !!d && d.teacherId === uid && l.teacherId !== uid,
      };
    })
    .sort((a, b) => a.period - b.period);
}

export const myAbsences = (db: DB, uid: string) =>
  db.absences.filter((a) => a.teacherId === uid && a.status === "active" && a.date >= todayIL()).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);

export const unreadCount = (db: DB, uid: string) => db.notifications.filter((n) => n.teacherId === uid && !n.readAt).length;

/** Same counting as the admin's teachers page: sick-day absences and choice days in this school year. */
export function balance(db: DB, uid: string) {
  const y = schoolYear();
  const t = db.teachers.find((x) => x.id === uid);
  return {
    allowed: t?.sickDaysAllowed ?? 0,
    sickUsed: db.absences.filter((a) => a.teacherId === uid && a.reason === "sick" && a.status === "active" && a.date >= y.from && a.date <= y.to).length,
    vacUsed: db.vacations.filter((v) => v.teacherId === uid && (v.status === "pending" || v.status === "approved") && v.date >= y.from && v.date <= y.to).length,
  };
}

export const myDivisions = (uid: string) => TEACHER_DIVISIONS[uid] ?? [];

// ── week ──────────────────────────────────────────────────
export const myWeek = (db: DB, uid: string) =>
  db.lessons
    .filter((l) => l.teacherId === uid && l.isActive)
    .sort((a, b) => a.day - b.day || a.period - b.period)
    .map((l) => ({ day: l.day, period: l.period, subject: subjectName(l.subjectId), classes: classNames(l.classIds), room: roomName(l.roomId) }));

// ── tasks ─────────────────────────────────────────────────
/**
 * The groups a teacher teaches. The real school has a study group for every lesson (whole classes included);
 * the demo school keeps groups only for the majors, so a teacher's whole-class lessons become one group per class and subject.
 */
export type TeacherGroup = { id: string; subject: string; classes: string; classIds: string[]; groupId: string | null; subjectId: string };
const wholeClassId = (classId: string, subjectId: string) => `class:${classId}:${subjectId}`;

export function myGroups(db: DB, uid: string): TeacherGroup[] {
  const real = STUDY_GROUPS
    .filter((g) => g.teacherId === uid || db.lessons.some((l) => l.groupId === g.id && l.teacherId === uid && l.isActive))
    .map((g) => {
      const ids = STUDY_GROUP_CLASSES.filter((x) => x.groupId === g.id).map((x) => x.classId).sort(classOrder);
      return { id: g.id, subject: subjectName(g.subjectId), classes: ids.map(className).join(", "), classIds: ids, groupId: g.id, subjectId: g.subjectId };
    });
  const whole = new Map<string, TeacherGroup>();
  for (const l of db.lessons)
    if (l.teacherId === uid && l.isActive && !l.groupId)
      for (const c of l.classIds) {
        const id = wholeClassId(c, l.subjectId);
        if (!whole.has(id)) whole.set(id, { id, subject: subjectName(l.subjectId), classes: className(c), classIds: [c], groupId: null, subjectId: l.subjectId });
      }
  return [...real, ...whole.values()].sort((a, b) => byHe(a.subject, b.subject) || byHe(a.classes, b.classes));
}

/** The teacher's lessons per group (to suggest the hour of a test). */
export const myGroupLessons = (db: DB, uid: string) =>
  db.lessons
    .filter((l) => l.teacherId === uid && l.isActive)
    .flatMap((l) => (l.groupId ? [{ groupId: l.groupId, day: l.day, period: l.period }] : l.classIds.map((c) => ({ groupId: wholeClassId(c, l.subjectId), day: l.day, period: l.period }))));

/** "My requests": tests and tasks the teacher asked for, from today on. */
export const myRequests = (db: DB, uid: string) =>
  db.events
    .filter((e) => e.requestedBy === uid && e.status !== "cancelled" && e.date >= todayIL())
    .sort((a, b) => a.date.localeCompare(b.date) || (a.period ?? -1) - (b.period ?? -1) || a.id - b.id)
    .map((e) => ({ ...e, classes: e.targetIds.filter((id) => CLASSES.some((c) => c.id === id)).sort(classOrder).map(className).join(", ") }));
