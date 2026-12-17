import { connection } from "next/server";
import { Suspense } from "react";
import { Badge, Card, Empty, Shell, Skeleton, btn, btnGhost, input } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatDate, schoolYear } from "@/lib/dates";
import { adminNav } from "@/lib/nav";
import { decideVacation, createTeacher, resetTeacherPassword, setSickDays, toggleAdminRole, toggleTeacherActive } from "../people-actions";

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
  const y = schoolYear();
  const pending = (await sql`select v.id, v.date::text as date, t.full_name from vacation_requests v join teachers t on t.id = v.teacher_id
    where v.status = 'pending' order by v.date`) as Row[];
  const teachers = (await sql`
    select t.id, t.full_name, t.active, t.sick_days_allowed::float as sick_allowed,
           (select count(*)::int from absences a where a.teacher_id = t.id and a.reason = 'sick' and a.status = 'active' and a.date between ${y.from}::date and ${y.to}::date) as sick_used,
           (select count(*)::int from vacation_requests v where v.teacher_id = t.id and v.status in ('pending','approved') and v.date between ${y.from}::date and ${y.to}::date) as vac_used, u.is_admin, u.status, u.must_change_password,
           (select array_agg(division_id order by division_id) from teacher_divisions d where d.teacher_id = t.id) as divisions,
           (select count(*)::int from lessons l where l.teacher_id = t.id and l.is_active) as lessons
    from teachers t join app_users u on u.teacher_id = t.id
    where ${q} = '' or t.full_name ilike ${"%" + q + "%"} order by t.active desc, t.full_name`) as Row[];
  return (
    <Shell nav={adminNav} who={me.name} switchTo={{ href: "/teacher", label: "המערכת האישית שלי" }} wide>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="text-3xl font-bold">ניהול מורים</h1><p className="text-muted">{teachers.length} מורים. מורה לא צריך לפתוח חשבון בעצמו.</p></div>
          <form className="flex gap-2"><input name="q" aria-label="חיפוש מורה לפי שם" defaultValue={q} placeholder="חיפוש מורה" className={input + " py-1.5"} /><button className={btnGhost + " py-1.5"}>חיפוש</button></form>
        </div>
        {typeof sp.msg === "string" && <p className="rounded-xl bg-success-soft p-3 font-medium text-success">{sp.msg}</p>}
        {typeof sp.err === "string" && <p role="alert" className="rounded-xl bg-danger-soft p-3 font-medium text-danger">{sp.err}</p>}

        {pending.length > 0 && (
          <Card>
            <h2 className="mb-3 text-lg font-bold">בקשות ימי בחירה ממתינות</h2>
            <ul className="divide-y divide-line">
              {pending.map((r) => (
                <li key={r.id as number} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span><strong>{r.full_name as string}</strong> · {formatDate(r.date as string)}</span>
                  <span className="flex gap-2">
                    <form action={decideVacation}><input type="hidden" name="id" value={r.id as number} /><input type="hidden" name="approve" value="1" /><button className={btn + " min-h-10 px-4 py-1"}>אישור</button></form>
                    <form action={decideVacation}><input type="hidden" name="id" value={r.id as number} /><input type="hidden" name="approve" value="0" /><button className={btnGhost + " min-h-10 px-4 py-1"}>דחייה</button></form>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}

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
            <table className="w-full min-w-[900px] text-sm">
              <thead><tr className="bg-bg text-start text-muted"><th className="p-3 text-start">שם</th><th className="p-3 text-start">חטיבה</th><th className="p-3 text-start">ימי מחלה (נוצלו / מותר)</th><th className="p-3 text-start">ימי בחירה</th><th className="p-3 text-start">חשבון</th><th className="p-3" /></tr></thead>
              <tbody>
                {teachers.map((t) => (
                  <tr key={t.id as string} className={`border-t border-line ${t.active ? "" : "opacity-50"}`}>
                    <td className="p-3 font-medium">{t.full_name as string} {t.is_admin === true && <Badge tone="primary">הנהלה</Badge>}</td>
                    <td className="p-3">{(Array.isArray(t.divisions) ? (t.divisions as string[]) : []).map((d) => d === "middle" ? "ביניים" : "עליונה").join(" + ")}</td>
                    <td className="p-3">
                      <form action={setSickDays} className="flex items-center gap-1.5">
                        <input type="hidden" name="teacherId" value={t.id as string} />
                        <span className={(t.sick_used as number) > (t.sick_allowed as number) ? "font-bold text-danger" : ""}>{t.sick_used as number}</span> /
                        <input name="days" type="number" min={0} max={365} step={0.5} defaultValue={t.sick_allowed as number} aria-label={`ימי מחלה מותרים ל${t.full_name as string}`} className={input + " !min-h-9 !w-20 !py-1"} />
                        <button className={btnGhost + " px-3 py-1 text-xs"} aria-label={`שמירת ימי מחלה ל${t.full_name as string}`}>שמירה</button>
                      </form>
                    </td>
                    <td className="p-3">{t.vac_used as number} / 2</td>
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
