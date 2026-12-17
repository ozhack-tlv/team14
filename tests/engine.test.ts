import { describe, expect, it } from "vitest";
import { solve } from "../src/lib/engine/engine";
import { validate } from "../src/lib/engine/validator";
import type { DivisionId, EngineInput, Lesson } from "../src/lib/engine/types";

const policies = {
  middle: { allowSubstitution: true, allowEarlyRelease: false, allowLateStart: false, maxPeriod: 9 },
  high: { allowSubstitution: false, allowEarlyRelease: true, allowLateStart: true, maxPeriod: 10 },
};
const names = ["מתמטיקה", "ספרות", "פיזיקה", "אזרחות", "היסטוריה", "אנגלית"];

// class c1: math(t1) lit(t2) physics(t3) civics(t4) history(t5) english(t6) at periods 1..6
function build(division: DivisionId, absent: string[] = ["3"], extra: Partial<EngineInput> = {}): EngineInput {
  const lessons: Lesson[] = names.map((name, i) => ({
    id: `l${i + 1}`, classIds: ["c1"], divisionIds: [division], teacherId: `t${i + 1}`, subjectId: `s${i + 1}`,
    subjectName: name, roomId: `r${i + 1}`, period: i + 1, locked: false,
  }));
  const abs = new Set<string>();
  for (const t of absent) for (let p = 0; p <= 10; p++) abs.add(`t${t}:${p}`);
  const ts = ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8"];
  return {
    lessons, policies, absent: abs, unavailable: new Set(), externalBusy: new Set(),
    teacherDivisions: Object.fromEntries(ts.map((t) => [t, [division]])),
    teacherSubjects: { t7: ["s3"] },
    teacherNames: { t3: "פיזיקאי", t6: "אנגלי", t7: "מחליף", t8: "ח" },
    classNames: { c1: "י״ב 2" }, classDivision: { c1: division }, activeTeachers: ts,
    ...extra,
  };
}

describe("engine", () => {
  it("high division: moves english into the gap, no substitution", () => {
    const r = solve(build("high"));
    const eng = r.placed.find((p) => p.subjectName === "אנגלית")!;
    expect(eng.period).toBe(3);
    expect(eng.status).toBe("moved");
    expect(r.placed.find((p) => p.subjectName === "פיזיקה")!.status).toBe("cancelled");
    expect(r.placed.some((p) => p.status === "substitute")).toBe(false);
    expect(r.violations).toEqual([]);
    expect(r.stats.windowsAvoided).toBe(1);
  });

  it("middle division: uses a substitute instead of releasing students early", () => {
    const r = solve(build("middle"));
    const phys = r.placed.find((p) => p.subjectName === "פיזיקה")!;
    expect(phys.status).toBe("substitute");
    expect(phys.teacherId).toBe("t7");
    expect(r.violations).toEqual([]);
  });

  it("never moves a locked lesson", () => {
    const input = build("high");
    input.lessons[5].locked = true;
    expect(solve(input).placed.find((p) => p.subjectName === "אנגלית")!.period).toBe(6);
  });

  it("is deterministic", () => {
    const f = () => solve(build("high")).placed.map((p) => [p.lessonId, p.period, p.teacherId]);
    expect(f()).toEqual(f());
  });

  it("validator catches double booking, absent teacher and forbidden substitution", () => {
    const input = build("high");
    const bad = solve(input).placed.map((p) => ({ ...p }));
    bad[0] = { ...bad[0], period: 2 };
    bad[2] = { ...bad[2], status: "substitute", period: 3, teacherId: "t3" };
    const codes = validate(input, bad).map((v) => v.code);
    expect(codes).toContain("class-double");
    expect(codes).toContain("absent");
    expect(codes).toContain("substitution-forbidden");
  });

  it("parallel groups move together as one block", () => {
    const input = build("high");
    input.absent = new Set(["t2:2"]); // literature teacher absent only at period 2
    input.lessons.push({ id: "lp", classIds: ["c1"], divisionIds: ["high"], teacherId: "t8", subjectId: "s9", subjectName: "מגמה", roomId: "r9", period: 2, locked: false });
    const r = solve(input);
    const a = r.placed.find((p) => p.lessonId === "l2")!;
    const b = r.placed.find((p) => p.lessonId === "lp")!;
    expect(a.period).toBe(b.period); // never split the parallel groups
    expect(r.violations).toEqual([]);
  });

  it("does not move a lesson into a period where the class is at חמד״ע", () => {
    const input = build("high");
    input.externalBusy = new Set(["c1:3"]);
    const r = solve(input);
    expect(r.placed.find((p) => p.subjectName === "אנגלית")!.period).not.toBe(3);
    expect(r.violations).toEqual([]);
  });

  it("shared lesson of both divisions: no substitute if one division forbids it", () => {
    const input = build("middle");
    input.lessons[2].divisionIds = ["middle", "high"];
    input.teacherDivisions = Object.fromEntries(Object.keys(input.teacherDivisions).map((t) => [t, ["middle", "high"] as DivisionId[]]));
    input.classDivision = { c1: "middle" };
    const r = solve(input);
    expect(r.placed.some((p) => p.status === "substitute")).toBe(false);
  });

  it("partial absence: the absent teacher's lesson moves to an hour they are present", () => {
    const input = build("high");
    input.absent = new Set(["t3:3"]);
    const r = solve(input);
    const phys = r.placed.find((p) => p.subjectName === "פיזיקה")!;
    expect(phys.status).toBe("moved");
    expect(phys.period).not.toBe(3);
    expect(r.violations).toEqual([]);
  });
});
