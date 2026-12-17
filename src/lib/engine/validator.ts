import { buildBlocks } from "./blocks";
import type { EngineInput, Placed, Violation } from "./types";

/**
 * Independent post-check. Re-derives every hard constraint from the raw input and shares no
 * logic with the optimizer. A schedule with violations must never be published.
 */
export function validate(input: EngineInput, placed: Placed[]): Violation[] {
  const v: Violation[] = [];
  const cn = (c: string) => input.classNames[c] ?? c;
  const tn = (t: string) => input.teacherNames[t] ?? t;
  const lname = (id: string) => { const l = input.lessons.find((x) => x.id === id); return l ? `${l.subjectName} (${l.classIds.map(cn).slice(0, 3).join(", ")})` : id; };
  const original = new Map(input.lessons.map((l) => [l.id, l]));
  const { blockOf } = buildBlocks(input.lessons);
  const teacherAt = new Map<string, string>();
  const classAt = new Map<string, number>(); // class:period -> block
  const roomAt = new Map<string, { block: number; moved: boolean }>();
  const subs = new Map<string, number>();

  for (const p of placed) {
    const src = original.get(p.lessonId);
    if (!src) { v.push({ code: "unknown", message: `שיעור ${p.lessonId} לא קיים במערכת המקורית` }); continue; }
    if (p.status === "cancelled") {
      if (p.period !== null) v.push({ code: "cancelled-with-period", message: `שיעור מבוטל ${p.lessonId} משובץ` });
      continue;
    }
    if (p.period === null) { v.push({ code: "missing", message: `לשיעור ${lname(p.lessonId)} אין שעה` }); continue; }
    const moved = p.period !== src.period;
    if (moved && src.locked) v.push({ code: "locked", message: `השיעור ${lname(p.lessonId)} נעול ואי אפשר להזיז אותו` });
    if (moved) for (const d of src.divisionIds)
      if (p.period < 1 || p.period > input.policies[d].maxPeriod)
        v.push({ code: "hours", message: `שעה ${p.period} מחוץ לשעות הלימודים של החטיבה (${lname(p.lessonId)})` });
    if (p.teacherId) {
      if (input.absent.has(`${p.teacherId}:${p.period}`)) v.push({ code: "absent", message: `${tn(p.teacherId)} נעדר/ת בשעה ${p.period}` });
      if (input.unavailable.has(`${p.teacherId}:${p.period}`)) v.push({ code: "unavailable", message: `${tn(p.teacherId)} סימן/ה שאינו/ה זמין/ה בשעה ${p.period}` });
      const tk = `${p.teacherId}:${p.period}`;
      if (teacherAt.has(tk)) v.push({ code: "teacher-double", message: `${tn(p.teacherId)} כבר מלמד/ת בשעה ${p.period} (שיעור כפול)` });
      teacherAt.set(tk, p.lessonId);
    }
    if (p.status === "substitute") {
      for (const d of src.divisionIds) {
        if (!input.policies[d].allowSubstitution) v.push({ code: "substitution-forbidden", message: `מילוי מקום אסור לפי המדיניות של ${d === "middle" ? "חטיבת הביניים" : "החטיבה העליונה"}` });
        if (!(input.teacherDivisions[p.teacherId!] ?? []).includes(d)) v.push({ code: "substitute-division", message: `${tn(p.teacherId!)} לא משויך/ת ל${d === "middle" ? "חטיבת הביניים" : "חטיבה העליונה"}` });
      }
      subs.set(p.teacherId!, (subs.get(p.teacherId!) ?? 0) + 1);
    }
    const b = blockOf.get(p.lessonId)!;
    for (const c of src.classIds) {
      const ck = `${c}:${p.period}`;
      const other = classAt.get(ck);
      if (other !== undefined && other !== b) v.push({ code: "class-double", message: `הכיתה ${cn(c)} כבר בשיעור אחר בשעה ${p.period}` });
      classAt.set(ck, b);
      if (moved && input.externalBusy.has(ck)) v.push({ code: "external", message: `הכיתה ${cn(c)} נמצאת בחמד״ע בשעה ${p.period}` });
    }
    if (p.roomId) {
      const rk = `${p.roomId}:${p.period}`;
      const other = roomAt.get(rk);
      if (other && other.block !== b && (other.moved || moved)) v.push({ code: "room-double", message: `החדר תפוס בשעה ${p.period}` });
      roomAt.set(rk, { block: b, moved: moved || (other?.moved ?? false) });
    }
  }
  if (placed.length !== input.lessons.length) v.push({ code: "count", message: "מספר השיעורים אינו תואם למקור" });
  return v;
}
