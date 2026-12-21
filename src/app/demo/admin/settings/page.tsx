"use client";
import { Card, DivisionBadge, Notice, btnGhost, input } from "@/components/ui";
import { DemoLoading, DemoShell, adminNav } from "@/app/demo/_lib/ui";
import { savePolicy } from "../_actions";
import { Submit, useAct, useAdmin, useSP } from "../_parts";

export default function DemoSettingsPage() {
  const s = useAdmin();
  const sp = useSP();
  const act = useAct();
  if (!s) return <DemoLoading nav={adminNav} />;
  const { db, user } = s;
  const policies = (["middle", "high"] as const).map((divisionId) => ({ divisionId, ...db.policies[divisionId] }));

  return (
    <DemoShell nav={adminNav} who={user.name}>
      <div className="flex flex-col gap-5">
        <h1 className="text-2xl font-bold">הגדרות</h1>
        {sp.has("saved") && <Notice tone="success">הכללים נשמרו.</Notice>}
        <div className="grid gap-4 md:grid-cols-2">
          {policies.map((p) => (
            <Card key={p.divisionId}>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-bold">{p.divisionId === "middle" ? "חטיבת ביניים" : "חטיבה עליונה"}</h2>
                <DivisionBadge id={p.divisionId} />
              </div>
              <form action={act(savePolicy)} className="flex flex-col gap-2.5">
                <input type="hidden" name="division" value={p.divisionId} />
                <label className="flex items-center gap-2"><input type="checkbox" name="sub" defaultChecked={p.allowSubstitution} className="size-4" /> מותר לשבץ מורה מחליף</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="early" defaultChecked={p.allowEarlyRelease} className="size-4" /> מותר לשחרר מוקדם (לבטל שיעור אחרון)</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="late" defaultChecked={p.allowLateStart} className="size-4" /> מותר להתחיל מאוחר (לבטל שיעור ראשון)</label>
                <label className="flex items-center gap-2">שעת הלימודים האחרונה <input type="number" name="max_period" min={1} max={10} defaultValue={p.maxPeriod} className={input + " !w-20"} /></label>
                <Submit className={btnGhost + " w-fit"} pendingText="שומר…">שמירת {p.divisionId === "middle" ? "חטיבת ביניים" : "חטיבה עליונה"}</Submit>
              </form>
            </Card>
          ))}
        </div>
        <p className="text-sm text-muted">ברירת המחדל היא הנחת עבודה. בית הספר יכול לשנות אותה כאן בכל זמן.</p>
      </div>
    </DemoShell>
  );
}
