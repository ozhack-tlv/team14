import { Badge, Card, DivisionBadge, Empty } from "@/components/ui";
import type { ViewRow } from "@/lib/schedule/run";

const STATUS_LABEL: Record<string, string> = { moved: "הועבר", cancelled: "בוטל", substitute: "מילוי מקום", regular: "רגיל" };
const STATUS_TONE: Record<string, "primary" | "danger" | "warn" | "neutral"> = { moved: "primary", cancelled: "danger", substitute: "warn", regular: "neutral" };
const DIV = { middle: "חטיבת ביניים", high: "חטיבה עליונה" } as const;

/** Before/after per division, per affected class. Parallel groups share a period, so a cell lists them all. */
export function ResultView({ rows, classDivision }: { rows: ViewRow[]; classDivision: Record<string, "middle" | "high"> }) {
  const changed = rows.filter((r) => r.status !== "regular");
  return (
    <>
      {(["middle", "high"] as const).map((div) => {
        const classIds = [...new Set(changed.flatMap((r) => r.classIds))].filter((c) => classDivision[c] === div);
        const names = new Map(rows.flatMap((r) => r.classIds.map((c, i) => [c, r.classNames[i]] as const)));
        return (
          <Card key={div}>
            <div className="mb-4 flex items-center gap-3">
              <h2 className="text-lg font-bold">לפני ואחרי: {DIV[div]}</h2>
              <DivisionBadge id={div} />
              <span className="text-sm text-muted">{classIds.length} כיתות מושפעות</span>
            </div>
            {classIds.length === 0 ? <Empty>אין שינויים בחטיבה הזו.</Empty> : (
              <div className="flex flex-col gap-6">
                {classIds.map((c) => {
                  const mine = rows.filter((r) => r.classIds.includes(c));
                  const maxP = Math.max(...mine.map((r) => Math.max(r.originalPeriod, r.period ?? 0)));
                  const cell = (p: number, after: boolean) => {
                    const here = mine.filter((r) => (after ? r.period : r.originalPeriod) === p);
                    if (!here.length) return <span className="text-muted">—</span>;
                    const groups = new Map<string, { r: ViewRow; n: number }>();
                    for (const r of here) {
                      const k = `${r.subject}|${after ? r.status : ""}`;
                      groups.set(k, { r, n: (groups.get(k)?.n ?? 0) + 1 });
                    }
                    return [...groups.values()].map(({ r, n }, i) => (
                      <span key={r.lessonId}>{i > 0 && " / "}{r.subject}{n > 1 && ` ×${n}`}{after && r.status !== "regular" && <> <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge></>}</span>
                    ));
                  };
                  const periods = Array.from({ length: maxP }, (_, i) => i + 1);
                  return (
                    <div key={c}>
                      <h3 className="mb-2 font-bold">{names.get(c)}</h3>
                      <div className="grid gap-3 text-sm md:grid-cols-2">
                        <ol className="rounded-xl bg-bg p-3"><li className="mb-1 font-semibold text-muted">לפני</li>
                          {periods.map((p) => <li key={p}>{p}. {cell(p, false)}</li>)}</ol>
                        <ol className="rounded-xl bg-primary-soft p-3"><li className="mb-1 font-semibold text-primary">אחרי</li>
                          {periods.map((p) => <li key={p}>{p}. {cell(p, true)}</li>)}</ol>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <ul className="mt-4 flex flex-col gap-1.5 border-t border-line pt-3 text-sm text-muted">
              {changed.filter((r) => r.divisionIds.includes(div)).map((r) => (
                <li key={r.lessonId}><Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge> {r.explanation}</li>
              ))}
            </ul>
          </Card>
        );
      })}
    </>
  );
}
