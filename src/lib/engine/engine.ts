import { buildBlocks } from "./blocks";
import type { DivisionId, EngineInput, EngineResult, Lesson, Placed } from "./types";
import { validate } from "./validator";
import { WEIGHTS } from "./weights";

/**
 * Deterministic constrained local search (best-improvement hill climbing) over BLOCKS of
 * parallel lessons, with swaps, ejection chains and substitutions. No AI, no randomness:
 * the same input always gives the same result. It is an approximation; it does NOT claim a
 * mathematically optimal schedule. Hard constraints are enforced for every candidate and
 * re-checked by the independent validator.
 */

const DIVISION_NAME: Record<DivisionId, string> = { middle: "חטיבת הביניים", high: "החטיבה העליונה" };

type State = { blockPeriod: Map<number, number>; sub: Map<string, string> };

export function solve(input: EngineInput): EngineResult {
  const t0 = Date.now();
  const deadline = t0 + (input.deadlineMs ?? 3000);
  const { blockOf, members } = buildBlocks(input.lessons);
  const byId = new Map<string, Lesson>(input.lessons.map((l) => [l.id, l]));
  const blockIds = [...members.keys()];
  const blockLessons = (b: number) => members.get(b)!.map((id) => byId.get(id)!);
  const blockClasses = new Map(blockIds.map((b) => [b, [...new Set(blockLessons(b).flatMap((l) => l.classIds))]]));
  const blockLocked = new Map(blockIds.map((b) => [b, blockLessons(b).some((l) => l.locked)]));
  const blockMaxPeriod = new Map(
    blockIds.map((b) => [b, Math.min(...blockLessons(b).flatMap((l) => l.divisionIds.map((d) => input.policies[d].maxPeriod)))]),
  );

  const allClasses = [...new Set(input.lessons.flatMap((l) => l.classIds))];
  const origLast = new Map<string, number>();
  for (const l of input.lessons) for (const c of l.classIds) origLast.set(c, Math.max(origLast.get(c) ?? 0, l.period));
  for (const key of input.externalBusy) {
    const [c, p] = key.split(":");
    if (origLast.has(c)) origLast.set(c, Math.max(origLast.get(c)!, Number(p)));
  }

  const externalByClass = new Map<string, number[]>();
  for (const key of input.externalBusy) {
    const [c, p] = key.split(":");
    (externalByClass.get(c) ?? externalByClass.set(c, []).get(c)!).push(Number(p));
  }

  const initial: State = { blockPeriod: new Map(blockIds.map((b) => [b, byId.get(members.get(b)![0])!.period])), sub: new Map() };

  const materialize = (s: State): Placed[] =>
    input.lessons.map((l) => {
      const b = blockOf.get(l.id)!;
      const p = s.blockPeriod.get(b)!;
      const sub = s.sub.get(l.id);
      let status: Placed["status"];
      let period: number | null = p;
      let teacherId = l.teacherId;
      if (sub) { status = "substitute"; teacherId = sub; }
      else if (l.teacherId && (input.absent.has(`${l.teacherId}:${p}`) || input.unavailable.has(`${l.teacherId}:${p}`))) {
        status = "cancelled"; period = null; teacherId = null;
      } else status = p === l.period ? "regular" : "moved";
      return {
        lessonId: l.id, blockId: b, classIds: l.classIds, divisionIds: l.divisionIds, subjectId: l.subjectId,
        subjectName: l.subjectName, roomId: l.roomId, locked: l.locked, originalPeriod: l.period,
        originalTeacherId: l.teacherId, period, teacherId, status, explanation: "",
      };
    });

  // ---- hard constraints (cheap check used for every candidate) ----
  const feasible = (placed: Placed[]): boolean => {
    const teacherAt = new Set<string>();
    const classAt = new Map<string, number>();
    const roomAt = new Map<string, { block: number; moved: boolean }>();
    for (const p of placed) {
      if (p.period === null) continue;
      const moved = p.period !== p.originalPeriod;
      if (moved) for (const d of p.divisionIds) if (p.period < 1 || p.period > input.policies[d].maxPeriod) return false;
      if (p.teacherId) {
        const k = `${p.teacherId}:${p.period}`;
        if (teacherAt.has(k)) return false;
        teacherAt.add(k);
      }
      for (const c of p.classIds) {
        const k = `${c}:${p.period}`;
        const other = classAt.get(k);
        if (other !== undefined && other !== p.blockId) return false;
        classAt.set(k, p.blockId);
        if (moved && input.externalBusy.has(k)) return false;
      }
      if (p.roomId) {
        const k = `${p.roomId}:${p.period}`;
        const other = roomAt.get(k);
        if (other && other.block !== p.blockId && (other.moved || moved)) return false;
        roomAt.set(k, { block: p.blockId, moved: moved || (other?.moved ?? false) });
      }
    }
    return true;
  };

  // ---- scoring ----
  const classGaps = (placed: Placed[], c: string, occByClass: Map<string, Set<number>>): number => {
    const div = input.classDivision[c];
    const policy = input.policies[div];
    const occ = new Set(occByClass.get(c) ?? []);
    for (const p of externalByClass.get(c) ?? []) occ.add(p);
    const ps = [...occ].filter((p) => p >= 1);
    if (!ps.length) return policy.allowEarlyRelease ? 0 : origLast.get(c) ?? 0;
    const start = policy.allowLateStart ? Math.min(...ps) : 1;
    const end = policy.allowEarlyRelease ? Math.max(...ps) : origLast.get(c) ?? 0;
    let n = 0;
    for (let p = start; p <= end; p++) if (!occ.has(p)) n++;
    return n;
  };
  const occupancy = (placed: Placed[]) => {
    const m = new Map<string, Set<number>>();
    for (const p of placed) if (p.period !== null) for (const c of p.classIds) (m.get(c) ?? m.set(c, new Set()).get(c)!).add(p.period);
    return m;
  };
  const totalGaps = (placed: Placed[]) => {
    const occ = occupancy(placed);
    return allClasses.reduce((s, c) => s + classGaps(placed, c, occ), 0);
  };
  const score = (placed: Placed[]): number => {
    let s = 0;
    const subs = new Map<string, number>();
    for (const p of placed) {
      if (p.status === "cancelled") s += WEIGHTS.cancelLesson;
      else if (p.status === "moved") s += WEIGHTS.change;
      else if (p.status === "substitute") {
        s += (input.teacherSubjects[p.teacherId!] ?? []).includes(p.subjectId) ? WEIGHTS.substitute : WEIGHTS.substituteOtherSubject;
        subs.set(p.teacherId!, (subs.get(p.teacherId!) ?? 0) + 1);
      }
      if (p.period !== null) s += WEIGHTS.lateEnd * p.period;
    }
    for (const n of subs.values()) s += WEIGHTS.fairness * n * n;
    return s + WEIGHTS.window * totalGaps(placed);
  };

  const clone = (s: State): State => ({ blockPeriod: new Map(s.blockPeriod), sub: new Map(s.sub) });
  const move = (s: State, b: number, p: number) => {
    s.blockPeriod.set(b, p);
    for (const id of members.get(b)!) s.sub.delete(id); // a moved block drops its substitutes
  };
  const blocksOfClass = new Map<string, number[]>();
  for (const b of blockIds) for (const c of blockClasses.get(b)!) (blocksOfClass.get(c) ?? blocksOfClass.set(c, []).get(c)!).push(b);

  // Candidate moves for ONE affected block X (relocate, swap, ejection chain, substitution).
  const candidates = function* (X: number, s: State, placed: Placed[]): Generator<State> {
    const px = s.blockPeriod.get(X)!;
    const maxP = blockMaxPeriod.get(X)!;
    if (!blockLocked.get(X)) {
      for (let p = 1; p <= maxP; p++) if (p !== px) { const c = clone(s); move(c, X, p); yield c; }
      const neighbours = new Set(blockClasses.get(X)!.flatMap((c) => blocksOfClass.get(c)!));
      for (const Y of neighbours) {
        if (Y === X || blockLocked.get(Y)) continue;
        const py = s.blockPeriod.get(Y)!;
        { const c = clone(s); move(c, X, py); move(c, Y, px); yield c; }
        for (let r = 1; r <= blockMaxPeriod.get(Y)!; r++) if (r !== py && r !== px) { const c = clone(s); move(c, X, py); move(c, Y, r); yield c; }
      }
    }
    // substitution at the original period, only if EVERY division of the lesson allows it
    const busy = new Set(placed.filter((p) => p.period !== null && p.teacherId).map((p) => `${p.teacherId}:${p.period}`));
    for (const l of blockLessons(X)) {
      const cancelled = placed.find((p) => p.lessonId === l.id)!.status === "cancelled";
      if (!cancelled || px !== l.period || !l.divisionIds.every((d) => input.policies[d].allowSubstitution)) continue;
      for (const t of input.activeTeachers) {
        if (t === l.teacherId || busy.has(`${t}:${l.period}`) || input.absent.has(`${t}:${l.period}`)) continue;
        const td = input.teacherDivisions[t] ?? [];
        if (!l.divisionIds.every((d) => td.includes(d))) continue;
        const c = clone(s); c.sub.set(l.id, t); yield c;
      }
    }
  };

  // ---- search: each pass improves every affected block with its best move ----
  let state = initial;
  let placed = materialize(state);
  let current = score(placed);
  for (let pass = 0; pass < 30 && Date.now() < deadline; pass++) {
    let improved = false;
    const affected = [...new Set(placed.filter((p) => p.status === "cancelled").map((p) => p.blockId))].sort((a, b) => a - b);
    for (const X of affected) {
      let best: State | null = null;
      let bestScore = current - 1e-9;
      let bestPlaced = placed;
      let n = 0;
      for (const cand of candidates(X, state, placed)) {
        if ((++n & 63) === 0 && Date.now() > deadline) break;
        const pl = materialize(cand);
        if (!feasible(pl)) continue;
        const sc = score(pl);
        if (sc < bestScore) { best = cand; bestScore = sc; bestPlaced = pl; }
      }
      if (best) { state = best; placed = bestPlaced; current = bestScore; improved = true; }
      if (Date.now() > deadline) break;
    }
    if (!improved) break;
  }

  const baseline = materialize(initial);
  let violations = validate(input, placed);
  let method = "חיפוש מקומי דטרמיניסטי על מקבצי שיעורים מקבילים";
  if (violations.length) {
    placed = baseline;
    method = "חזרה למצב בטוח (בוטלו רק שיעורים מושפעים) לאחר כשל בבדיקת תקינות";
    violations = validate(input, placed);
  }

  // ---- explanations (templates, no AI) ----
  const occNow = occupancy(placed), occBase = occupancy(baseline);
  const tn = (id: string | null) => (id ? input.teacherNames[id] ?? id : "");
  const cn = (p: Placed) => p.classIds.map((c) => input.classNames[c] ?? c).slice(0, 4).join(", ") + (p.classIds.length > 4 ? "…" : "");
  const unresolved: EngineResult["unresolved"] = [];
  const baseById = new Map(baseline.map((p) => [p.lessonId, p]));
  const final = placed.map((p) => {
    const where = `${p.subjectName} (${cn(p)})`;
    const divs = p.divisionIds.map((d) => DIVISION_NAME[d]).join(" ו");
    if (p.status === "moved") {
      const dir = p.period! < p.originalPeriod ? "הוקדם" : "נדחה";
      const trigger = blockLessons(p.blockId).find((l) => l.teacherId && input.absent.has(`${l.teacherId}:${l.period}`));
      const cause = trigger
        ? trigger.id === p.lessonId
          ? `כי ${tn(p.originalTeacherId)} נעדר בשעה ${p.originalPeriod} והיה זמין בשעה ${p.period}`
          : `יחד עם מקבץ השיעורים המקביל, כי ${tn(trigger.teacherId)} נעדר בשעה ${p.originalPeriod}`
        : "כדי לפנות את השעה לשיעור שהמורה שלו נעדר";
      const reduced = p.classIds.some((c) => classGaps(placed, c, occNow) === 0 && classGaps(baseline, c, occBase) > 0);
      return { ...p, explanation: `שיעור ${where} ${dir} מהשעה ${p.originalPeriod} לשעה ${p.period} ${cause}${reduced ? ", וכך נמנע חלון במערכת הכיתה" : ""}.` };
    }
    if (p.status === "substitute") {
      const match = (input.teacherSubjects[p.teacherId!] ?? []).includes(p.subjectId);
      return { ...p, explanation: `מילוי מקום: ${tn(p.teacherId)} ${match ? "מלמד" : "משגיח"} ב${p.subjectName} (${cn(p)}) בשעה ${p.period} במקום ${tn(p.originalTeacherId)}. ${divs} מאפשרת מילוי מקום.` };
    }
    if (p.status === "cancelled") {
      const why = p.locked ? "השיעור נעול" : `לא נמצא שיבוץ חלופי שעומד בחוקי ${divs}`;
      unresolved.push({ lessonId: p.lessonId, description: `${where} בשעה ${p.originalPeriod} (${tn(p.originalTeacherId)} נעדר): ${why}.` });
      return { ...p, explanation: `שיעור ${where} בוטל: ${tn(p.originalTeacherId)} נעדר, ${why}.` };
    }
    return p;
  });

  return {
    placed: final,
    unresolved,
    violations,
    stats: {
      absencesLessons: baseline.filter((p) => baseById.get(p.lessonId)!.status === "cancelled").length,
      cancelled: final.filter((p) => p.status === "cancelled").length,
      moved: final.filter((p) => p.status === "moved").length,
      substituted: final.filter((p) => p.status === "substitute").length,
      windowsAvoided: Math.max(0, totalGaps(baseline) - totalGaps(placed)),
      computeMs: Date.now() - t0,
      method,
    },
  };
}
