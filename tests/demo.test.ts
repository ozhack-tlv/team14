import { describe, expect, it } from "vitest";
import { SEED, rank, studentDay, type State } from "../src/app/demo/data";

describe("/demo substitute ranking (same rules as the real admin screen)", () => {
  it("picks the free teacher who teaches the subject and knows the class", () => {
    const best = rank(SEED, "l2").find((c) => c.available)!;
    expect(best.name).toBe("נועה שפירא");
    expect(best.score).toBe(80);
    // a teacher of the same subject who is teaching at that hour is never offered
    expect(rank(SEED, "l2").find((c) => c.name === "אלון ברק")?.available).toBe(false);
  });
  it("a second substitution the same day costs points, and a refusal removes the teacher", () => {
    const s: State = { ...SEED, cases: [{ ...SEED.cases[0], status: "assigned", sub: "noa" }, { lessonId: "l6", absent: "michal", reason: "sick", reportedAt: "09:00", status: "open", declined: [] }] };
    expect(rank(s, "l6").find((c) => c.available)).toMatchObject({ name: "נועה שפירא", score: 70 });
    const declined: State = { ...s, cases: [s.cases[0], { ...s.cases[1], declined: ["noa"] }] };
    expect(rank(declined, "l6").find((c) => c.available)?.name).not.toBe("נועה שפירא");
  });
  it("the student sees only their majors, the late start, and the substitute once assigned", () => {
    const day = studentDay(SEED);
    expect(day.map((r) => r.lesson.subject)).not.toContain("פיזיקה");
    expect(day[0].state).toBe("cancelled");
    expect(day.find((r) => r.lesson.id === "l2")?.state).toBe("pending");
    const after = studentDay({ ...SEED, cases: [{ ...SEED.cases[0], status: "assigned", sub: "noa" }] });
    expect(after.find((r) => r.lesson.id === "l2")).toMatchObject({ state: "substitute", teacher: "נועה שפירא" });
  });
});
