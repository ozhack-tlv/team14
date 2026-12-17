import { connection } from "next/server";
import { Suspense } from "react";
import { Card, DivisionBadge, Shell, Skeleton, btnGhost, input } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { adminNav } from "@/lib/nav";
import { savePolicy } from "../actions";

export default function SettingsPage({ searchParams }: PageProps<"/admin/settings">) {
  return (
    <Suspense fallback={<Shell nav={adminNav} wide><Skeleton /></Shell>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/admin/settings">["searchParams"] }) {
  await connection();
  const user = await requireAdmin();
  const sp = await searchParams;
  const policies = (await sql`select * from division_policies order by division_id desc`) as Record<string, unknown>[];
  return (
    <Shell nav={adminNav} who={user.name} switchTo={{ href: "/teacher", label: "המערכת האישית שלי" }} wide>
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">הגדרות בית הספר</h1>
          <p className="text-muted">הכללים שהחישוב משתמש בהם כשמורה נעדר/ת. לכל חטיבה כללים משלה.</p>
        </div>
        {sp.saved && <p role="status" className="rounded-xl bg-success-soft p-3 text-success">ההגדרות נשמרו. הן יחולו בחישוב הבא.</p>}
        <div className="grid gap-4 md:grid-cols-2">
          {policies.map((p) => (
            <Card key={p.division_id as string}>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-bold">{p.division_id === "middle" ? "חטיבת ביניים" : "חטיבה עליונה"}</h2>
                <DivisionBadge id={p.division_id as "middle" | "high"} />
              </div>
              <form action={savePolicy} className="flex flex-col gap-2.5">
                <input type="hidden" name="division" value={p.division_id as string} />
                <label className="flex items-center gap-2"><input type="checkbox" name="sub" defaultChecked={p.allow_substitution as boolean} className="size-4" /> מותר לשבץ מורה מחליף</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="early" defaultChecked={p.allow_early_release as boolean} className="size-4" /> מותר לשחרר מוקדם (לבטל שיעור אחרון)</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="late" defaultChecked={p.allow_late_start as boolean} className="size-4" /> מותר להתחיל מאוחר (לבטל שיעור ראשון)</label>
                <label className="flex items-center gap-2">שעת הלימודים האחרונה <input type="number" name="max_period" min={1} max={10} defaultValue={p.max_period as number} className={input + " !w-20"} /></label>
                <button className={btnGhost + " w-fit"}>שמירת {p.division_id === "middle" ? "חטיבת ביניים" : "חטיבה עליונה"}</button>
              </form>
            </Card>
          ))}
        </div>
        <p className="text-sm text-muted">ברירת המחדל היא הנחת עבודה. בית הספר יכול לשנות אותה כאן בכל זמן.</p>
      </div>
    </Shell>
  );
}
