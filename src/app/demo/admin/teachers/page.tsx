"use client";
import { Badge, Card, Notice, btn, btnGhostSm, input } from "@/components/ui";
import { TEACHER_DIVISIONS } from "@/app/demo/_lib/school";
import { DemoLoading, DemoShell, adminNav } from "@/app/demo/_lib/ui";
import { createTeacher, isAdminUser, resetTeacherPassword, toggleAdminRole, toggleTeacherActive } from "../_actions";
import { Submit, useAct, useAdmin, useSP } from "../_parts";

export default function DemoTeachersPage() {
  const s = useAdmin();
  const sp = useSP();
  const act = useAct();
  if (!s) return <DemoLoading nav={adminNav} wide />;
  const { db, user } = s;

  const q = sp.str("q").trim();
  const list = db.teachers
    .filter((t) => !q || t.fullName.includes(q))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.fullName.localeCompare(b.fullName, "he"));

  return (
    <DemoShell nav={adminNav} who={user.name} wide>
      <div className="flex flex-col gap-6">
        <h1 className="text-2xl font-bold">מורים וצוות ({db.teachers.filter((t) => t.active).length} פעילים)</h1>
        {sp.str("created") && <Notice tone="success">נוסף מורה חדש: <strong>{sp.str("created")}</strong> (משתמש: <code dir="ltr">{sp.str("u")}</code>, סיסמה זמנית: <code dir="ltr">{sp.str("p")}</code>).</Notice>}
        {sp.str("reset") && <Notice tone="success">סיסמה זמנית חדשה: <code dir="ltr">{sp.str("p")}</code>.</Notice>}
        {sp.str("err") && <Notice tone="danger">{sp.str("err")}</Notice>}

        <Card>
          <h2 className="mb-3 text-lg font-bold">הוספת מורה חדש/ה</h2>
          <form action={act(createTeacher)} className="flex flex-wrap items-end gap-3">
            <label className="min-w-52 flex-1 text-sm text-muted">שם מלא
              <input name="name" required maxLength={80} placeholder="למשל: אבי לוי" className={input + " mt-1"} />
            </label>
            <fieldset className="flex items-center gap-3 pb-2 text-sm">
              <label className="flex items-center gap-1.5"><input type="checkbox" name="division" value="middle" defaultChecked className="size-4" /> חטיבת ביניים</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" name="division" value="high" defaultChecked className="size-4" /> חטיבה עליונה</label>
            </fieldset>
            <Submit className={btn} pendingText="מוסיף…">הוספה</Submit>
          </form>
        </Card>

        <div className="overflow-x-auto rounded-xl border border-line bg-card">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line bg-bg text-xs text-muted"><th className="px-4 py-2 text-start">שם</th><th className="px-4 py-2 text-start">חטיבות</th><th className="px-4 py-2 text-start">סטטוס</th><th className="px-4 py-2 text-end">פעולות</th></tr></thead>
            <tbody className="divide-y divide-line">
              {list.map((t) => {
                const divs = TEACHER_DIVISIONS[t.id] ?? [];
                const adm = isAdminUser(db, t.id);
                return (
                  <tr key={t.id} className={t.active ? "" : "opacity-60"}>
                    <td className="px-4 py-2 font-semibold">{t.fullName} {adm && <Badge tone="primary">הנהלה</Badge>}</td>
                    <td className="px-4 py-2">
                      <div className="flex gap-1">{divs.map((d) => <Badge key={d} tone={d === "middle" ? "warn" : "primary"}>{d === "middle" ? "ביניים" : "עליונה"}</Badge>)}</div>
                    </td>
                    <td className="px-4 py-2">{t.active ? <Badge tone="success">פעיל/ה</Badge> : <Badge tone="neutral">לא פעיל/ה</Badge>}</td>
                    <td className="px-4 py-2">
                      <div className="flex justify-end gap-1.5">
                        <form action={act(toggleAdminRole)}><input type="hidden" name="teacherId" value={t.id} /><Submit className={btnGhostSm}>{adm ? "הסרת הנהלה" : "הפוך להנהלה"}</Submit></form>
                        <form action={act(resetTeacherPassword)}><input type="hidden" name="teacherId" value={t.id} /><Submit className={btnGhostSm}>איפוס סיסמה</Submit></form>
                        <form action={act(toggleTeacherActive)}><input type="hidden" name="teacherId" value={t.id} /><Submit className={btnGhostSm}>{t.active ? "השבתה" : "הפעלה"}</Submit></form>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </DemoShell>
  );
}
