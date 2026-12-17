// Integration test against the real database (read-only: nothing is written).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function env() {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) process.env[m[1]] ??= m[2].replace(/^["']|["']$/g, "");
  }
}
env();

describe.skipIf(!process.env.DATABASE_URL)("engine on the real timetable (simulation, no writes)", () => {
  it("handles several absent teachers on a Sunday without violations", async () => {
    const { loadEngineInput } = await import("../src/lib/schedule/load");
    const { solve } = await import("../src/lib/engine/engine");
    const date = "2026-12-20"; // Sunday
    const base = await loadEngineInput(date, []);
    // the 3 teachers with the most lessons that day
    const load = new Map<string, number>();
    for (const l of base.lessons) if (l.teacherId) load.set(l.teacherId, (load.get(l.teacherId) ?? 0) + 1);
    const top = [...load.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => ({ teacherId: t, from: 0, to: 10 }));
    const input = await loadEngineInput(date, top);
    const t0 = Date.now();
    const r = solve(input);
    console.log("lessons", input.lessons.length, "stats", JSON.stringify(r.stats), "ms", Date.now() - t0);
    expect(r.violations).toEqual([]);
    expect(r.stats.absencesLessons).toBeGreaterThan(0);
    expect(r.stats.computeMs).toBeLessThan(5000);
  });
});
