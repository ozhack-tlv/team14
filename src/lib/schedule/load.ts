import "server-only";
import { sql } from "@/lib/db";
import { dayIndex } from "@/lib/dates";
import type { DivisionId, EngineInput, Lesson } from "@/lib/engine/types";

type Row = Record<string, unknown>;
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : typeof v === "string" ? (v.replace(/[{}]/g, "").split(",").filter(Boolean) as T[]) : []);

export type HypotheticalAbsence = { teacherId: string; from: number; to: number };

/** Loads one weekday of the real timetable plus the active absences (or hypothetical ones for a simulation). */
export async function loadEngineInput(date: string, hypothetical?: HypotheticalAbsence[]): Promise<EngineInput> {
  const day = dayIndex(date);
  const [lessons, policies, absences, unavail, tdiv, tsub, teachers, classes, external] = await Promise.all([
    sql`select l.id, l.period, l.locked, l.teacher_id, l.subject_id, s.name as subject_name, l.room_id,
               array_agg(lc.class_id) as class_ids
        from lessons l join subjects s on s.id = l.subject_id
        join lesson_classes lc on lc.lesson_id = l.id
        where l.day = ${day} and l.is_active group by l.id, s.name order by l.id`,
    sql`select * from division_policies`,
    hypothetical
      ? Promise.resolve([] as Row[])
      : sql`select teacher_id, period_from, period_to from absences where date = ${date} and status = 'active'`,
    sql`select teacher_id, period from teacher_unavailability where day = ${day}`,
    sql`select teacher_id, division_id from teacher_divisions`,
    sql`select teacher_id, subject_id from teacher_subjects`,
    sql`select id, full_name from teachers where active order by id`,
    sql`select c.id, c.name, g.division_id from classes c join grades g on g.id = c.grade_id`,
    sql`select class_id, period from external_slots where day = ${day}`,
  ]);

  const pol = {} as EngineInput["policies"];
  for (const p of policies as Row[])
    pol[p.division_id as DivisionId] = {
      allowSubstitution: p.allow_substitution as boolean,
      allowEarlyRelease: p.allow_early_release as boolean,
      allowLateStart: p.allow_late_start as boolean,
      maxPeriod: p.max_period as number,
    };

  const absent = new Set<string>();
  const ranges = hypothetical
    ? hypothetical.map((h) => ({ t: h.teacherId, from: h.from, to: h.to }))
    : (absences as Row[]).map((a) => ({ t: a.teacher_id as string, from: a.period_from as number, to: a.period_to as number }));
  for (const r of ranges) for (let p = r.from; p <= r.to; p++) absent.add(`${r.t}:${p}`);

  const classDivision = Object.fromEntries((classes as Row[]).map((c) => [c.id as string, c.division_id as DivisionId]));
  const teacherDivisions: EngineInput["teacherDivisions"] = {};
  for (const r of tdiv as Row[]) (teacherDivisions[r.teacher_id as string] ??= []).push(r.division_id as DivisionId);
  const teacherSubjects: EngineInput["teacherSubjects"] = {};
  for (const r of tsub as Row[]) (teacherSubjects[r.teacher_id as string] ??= []).push(r.subject_id as string);

  return {
    lessons: (lessons as Row[]).map((l): Lesson => {
      const classIds = arr<string>(l.class_ids);
      return {
        id: l.id as string,
        classIds,
        divisionIds: [...new Set(classIds.map((c) => classDivision[c]))],
        teacherId: l.teacher_id as string | null,
        subjectId: l.subject_id as string,
        subjectName: l.subject_name as string,
        roomId: l.room_id as string | null,
        period: l.period as number,
        locked: l.locked as boolean,
      };
    }),
    policies: pol,
    absent,
    unavailable: new Set((unavail as Row[]).map((u) => `${u.teacher_id}:${u.period}`)),
    externalBusy: new Set((external as Row[]).map((e) => `${e.class_id}:${e.period}`)),
    teacherDivisions,
    teacherSubjects,
    teacherNames: Object.fromEntries((teachers as Row[]).map((t) => [t.id as string, t.full_name as string])),
    classNames: Object.fromEntries((classes as Row[]).map((c) => [c.id as string, c.name as string])),
    classDivision,
    activeTeachers: (teachers as Row[]).map((t) => t.id as string),
  };
}
