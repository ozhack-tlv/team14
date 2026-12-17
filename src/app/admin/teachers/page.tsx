import { connection } from "next/server";
import { Suspense } from "react";
import { Badge, Card, Empty, Shell, Skeleton, btn, btnGhost, input } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { adminNav } from "@/lib/nav";
import { createTeacher, resetTeacherPassword, toggleAdminRole, toggleTeacherActive } from "../people-actions";

export default function TeachersPage({ searchParams }: PageProps<"/admin/teachers">) {
  return (
    <Suspense fallback={<Shell nav={adminNav} wide><Skeleton /></Shell>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

type Row = Record<string, unknown>;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

async function Content({ searchParams }: { searchParams: PageProps<"/admin/teachers">["searchParams"] }) {
  await connection();
  const me = await requireAdmin();
  const sp = await searchParams;
  const q = str(sp.q).trim();
  const teachers = (await sql`
    select t.id, t.full_name, t.active, u.is_admin, u.status, u.must_change_password,
           (select array_agg(division_id order by division_id) from teacher_divisions d where d.teacher_id = t.id) as divisions,
           (select count(*)::int from lessons l where l.teacher_id = t.id and l.is_active) as lessons
    from teachers t join app_users u on u.teacher_id = t.id
    where ${q} = '' or t.full_name ilike ${"%" + q + "%"} order by t.active desc, t.full_name`) as Row[];
  return (
    <Shell nav={adminNav} who={me.name} switchTo={{ href: "/teacher", label: "חזרה למערכת האישית שלי" }} wide>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="text-3xl font-bold">ניהול מורים</h1><p className="text-muted">{teachers.length} מורים. מורה לא צריך לפתוח חשבון בעצמו.</p></div>
          <form className="flex gap-2"><input name="q" defaultValue={q} placeholder="חיפוש מורה" className={input + " py-1.5"} /><button className={btnGhost + " py-1.5"}>חיפוש</button></form>
        </div>
        {typeof sp.msg === "string" && <p className="rounded-xl bg-success-soft p-3 font-medium text-success">{sp.msg}</p>}
        {typeof sp.err === "string" && <p role="alert" className="rounded-xl bg-danger-soft p-3 font-medium text-danger">{sp.err}</p>}

        <Card>
          <h2 className="mb-3 text-lg font-bold">הוספת מורה</h2>
          <form action={createTeacher} className="flex flex-wrap items-end gap-3">
            <label className="text-sm text-muted">שם מלא<input name="name" required className={input} /></label>
            <fieldset className="flex gap-3 pb-2 text-sm">
              <label className="flex items-center gap-1"><input type="checkbox" name="division" value="middle" /> חטיבת ביניים</label>
              <label className="flex items-center gap-1"><input type="checkbox" name="division" value="high" /> חטיבה עליונה</label>
            </fieldset>
            <button className={btn}>יצירת חשבון</button>
          </form>
          <p className="mt-2 text-xs text-muted">הסיסמה הראשונית: admin ואחריו שם המשתמש ללא רווחים. המורה יתבקש לבחור סיסמה חדשה בכניסה הראשונה.</p>
        </Card>

        {teachers.length === 0 ? <Empty>לא נמצאו מורים.</Empty> : (
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="bg-bg text-start text-muted"><th className="p-3 text-start">שם</th><th className="p-3 text-start">חטיבה</th><th className="p-3 text-start">שיעורים</th><th className="p-3 text-start">חשבון</th><th className="p-3" /></tr></thead>
              <tbody>
                {teachers.map((t) => (
                  <tr key={t.id as string} className={`border-t border-line ${t.active ? "" : "opacity-50"}`}>
                    <td className="p-3 font-medium">{t.full_name as string} {t.is_admin === true && <Badge tone="primary">הנהלה</Badge>}</td>
                    <td className="p-3">{(Array.isArray(t.divisions) ? (t.divisions as string[]) : []).map((d) => d === "middle" ? "ביניים" : "עליונה").join(" + ")}</td>
                    <td className="p-3">{t.lessons as number}</td>
                    <td className="p-3">{!t.active ? <Badge tone="danger">מושבת</Badge> : t.must_change_password ? <Badge tone="warn">טרם נכנס/ה</Badge> : <Badge tone="success">פעיל</Badge>}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <form action={resetTeacherPassword}><input type="hidden" name="teacherId" value={t.id as string} /><button className={btnGhost + " px-3 py-1 text-xs"}>איפוס סיסמה</button></form>
                        <form action={toggleAdminRole}><input type="hidden" name="teacherId" value={t.id as string} /><button className={btnGhost + " px-3 py-1 text-xs"}>{t.is_admin ? "הסרת הרשאת ניהול" : "מתן הרשאת ניהול"}</button></form>
                        <form action={toggleTeacherActive}><input type="hidden" name="teacherId" value={t.id as string} /><button className={btnGhost + " px-3 py-1 text-xs"}>{t.active ? "השבתה" : "הפעלה"}</button></form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </Shell>
  );
}
