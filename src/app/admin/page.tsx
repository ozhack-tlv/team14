import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Card, DivisionBadge, Empty, Shell, Skeleton, StatStrip, btn, btnGhost, input } from "@/components/ui";
import { sql } from "@/lib/db";
import { formatDate, isSchoolDay, nextSchoolDay } from "@/lib/dates";
import { adminNav } from "@/lib/nav";
import { requireAdmin } from "@/lib/auth";
import { versionRows } from "@/lib/schedule/run";
import { markDeclineHandled } from "./people-actions";
import { ResultView } from "./ResultView";
import { publish, recompute, savePolicy } from "./actions";

export default function AdminPage({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense fallback={<Shell nav={adminNav}><Skeleton /></Shell>}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

type R = Record<string, unknown>;
const REASON: Record<string, string> = { sick: "מחלה", child_sick: "מחלת ילד", reserve: "מילואים", other: "אחר", vacation: "יום בחירה" };

async function Dashboard({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  await connection();
  const user = await requireAdmin();
  const sp = await searchParams;
  const dateParam = typeof sp.date === "string" ? sp.date : "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && isSchoolDay(dateParam) ? dateParam : nextSchoolDay();

  const [policies, absences, versions, classes] = await Promise.all([
    sql`select * from division_policies order by division_id desc`,
    sql`select a.id, a.period_from, a.period_to, a.reason, t.full_name as name from absences a join teachers t on t.id = a.teacher_id
        where a.date = ${date} and a.status = 'active' order by t.full_name`,
    sql`select id, status, summary from schedule_versions where date = ${date} and status in ('draft','published') order by id desc limit 1`,
    sql`select c.id, g.division_id from classes c join grades g on g.id = c.grade_id`,
  ]);
  const declines = (await sql`select x.id, x.teacher_id, x.lesson_id, x.date::text as date, x.period, x.subject, x.class_names, x.reason, x.note, t.full_name as name
    from substitution_declines x join teachers t on t.id = x.teacher_id where x.status = 'open' order by x.date, x.period`) as R[];
  const version = versions[0] as R | undefined;
  const rows = version ? await versionRows(version.id as number) : [];
  const unresolved = rows.filter((r) => r.status === "cancelled");
  const summary = (version?.summary ?? {}) as Record<string, number | string>;
  const violations = Number(summary.violations ?? 0);
  const published = version?.status === "published";
  const ready = absences.length === 0 || (published && violations === 0);
  const classDivision = Object.fromEntries((classes as R[]).map((c) => [c.id as string, c.division_id as "middle" | "high"]));

  return (
    <Shell nav={adminNav} who={user.name} switchTo={{ href: "/teacher", label: "חזרה למערכת האישית שלי" }} wide>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">לוח בקרה</h1>
            <p className="text-muted">{formatDate(date)} · פרסום מתוכנן ב-21:30</p>
          </div>
          <form className="flex items-end gap-2">
            <label className="text-sm text-muted">תאריך
              <input type="date" name="date" defaultValue={date} className={input} />
            </label>
            <button className={btnGhost}>הצגה</button>
          </form>
        </div>

        {sp.error && <p className="rounded-xl bg-danger-soft p-3 text-danger">{String(sp.error)}</p>}
        {sp.published && <p className="rounded-xl bg-success-soft p-3 text-success">המערכת פורסמה לתלמידים ולמורים.</p>}

        <Card className={ready ? "border-success/40 bg-success-soft" : "border-warn/40 bg-warn-soft"}>
          {absences.length === 0 ? (
            <p className="text-lg font-semibold text-success">המערכת למחר מוכנה. לא נדרשת פעולה נוספת.</p>
          ) : published ? (
            <p className="text-lg font-semibold text-success">המערכת המעודכנת פורסמה.</p>
          ) : version ? (
            <p className="text-lg font-semibold text-warn">יש טיוטה מוכנה לבדיקה ({unresolved.length} שיעורים מבוטלים ללא חלופה). אפשר לפרסם.</p>
          ) : (
            <p className="text-lg font-semibold text-warn">יש {absences.length} דיווחי היעדרות שעדיין לא חושבו.</p>
          )}
        </Card>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["/admin/schedules", "צפייה במערכות שעות"],
            ["/admin/absences", "היעדרויות ושיבוץ מחליף"],
            ["/admin/teachers", "ניהול מורים"],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="rounded-xl border border-line bg-card p-4 text-center font-semibold transition hover:border-primary hover:bg-primary-soft hover:text-primary">{label}</Link>
          ))}
        </div>

        {declines.length > 0 && (
          <Card className="border-2 border-warn/40 bg-warn-soft">
            <h2 className="mb-2 text-lg font-bold text-warn">מורים שביקשו לבטל מילוי מקום ({declines.length})</h2>
            <ul className="flex flex-col gap-2">
              {declines.map((d) => (
                <li key={d.id as number} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-card p-3">
                  <p className="min-w-0">
                    <strong>{d.name as string}</strong> · {formatDate(d.date as string)}, שעה {d.period as number} · {d.subject as string} {d.class_names as string}
                    <span className="block text-sm text-muted">{d.reason as string}: {d.note as string}</span>
                  </p>
                  <span className="flex gap-2">
                    <Link href={`/admin/schedules?view=teacher&mode=day&date=${d.date}&id=${d.teacher_id}&edit=${d.lesson_id}&sub=1`} className={btn + " min-h-10 px-4 py-1"}>שיבוץ מחליף אחר</Link>
                    <form action={markDeclineHandled}><input type="hidden" name="id" value={d.id as number} /><button className={btnGhost + " min-h-10 px-4 py-1"}>טופל</button></form>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <StatStrip items={[
          ["מורים נעדרים", absences.length],
          ["שיעורים מושפעים", Number(summary.absencesLessons ?? 0)],
          ["שינויים שבוצעו", Number(summary.moved ?? 0) + Number(summary.substituted ?? 0)],
          ["בוטלו ללא חלופה", unresolved.length],
        ]} />

        <Card>
          <h2 className="mb-3 text-lg font-bold">היעדרויות ל{formatDate(date)}</h2>
          {absences.length === 0 ? <Empty>אין היעדרויות מדווחות.</Empty> : (
            <ul className="divide-y divide-line">
              {absences.map((a) => (
                <li key={a.id as number} className="flex flex-wrap gap-2 py-2.5">
                  <strong className="flex-1">{a.name as string}</strong>
                  <span className="text-muted">{a.period_from === 0 && a.period_to === 10 ? "כל היום" : `שעות ${a.period_from}–${a.period_to}`} · {REASON[a.reason as string]}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <form action={recompute}><input type="hidden" name="date" value={date} /><button className={btn}>הפעלת חישוב</button></form>
            {version && version.status === "draft" && (
              <form action={publish}>
                <input type="hidden" name="date" value={date} /><input type="hidden" name="version" value={version.id as number} />
                <button className={btn + " bg-success"} disabled={violations > 0}>פרסום המערכת</button>
              </form>
            )}
          </div>
          {version && (
            <p className="mt-3 text-sm text-muted">
              חישוב ב-{String(summary.computeMs)} מ״ס · {String(summary.method)} · בדיקת תקינות: {violations === 0 ? "עברה" : `${violations} הפרות`} · חלונות שנמנעו: {String(summary.windowsAvoided)}
            </p>
          )}
        </Card>

        {/* A separate policy per division */}
        <div className="grid gap-4 md:grid-cols-2">
          {policies.map((p) => (
            <Card key={p.division_id as string}>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-bold">מדיניות: {p.division_id === "middle" ? "חטיבת ביניים" : "חטיבה עליונה"}</h2>
                <DivisionBadge id={p.division_id as "middle" | "high"} />
              </div>
              <form action={savePolicy} className="flex flex-col gap-2.5">
                <input type="hidden" name="division" value={p.division_id as string} />
                <label className="flex items-center gap-2"><input type="checkbox" name="sub" defaultChecked={p.allow_substitution as boolean} /> מילוי מקום מותר</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="early" defaultChecked={p.allow_early_release as boolean} /> שחרור מוקדם מותר</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="late" defaultChecked={p.allow_late_start as boolean} /> התחלה מאוחרת מותרת</label>
                <label className="flex items-center gap-2">שעה אחרונה מותרת <input type="number" name="max_period" min={1} max={10} defaultValue={p.max_period as number} className={input + " w-20"} /></label>
                <button className={btnGhost + " w-fit"}>שמירה</button>
              </form>
              <p className="mt-2 text-xs text-muted">כללי מילוי המקום המדויקים טרם אושרו על ידי בית הספר, ולכן ניתנים לשינוי.</p>
            </Card>
          ))}
        </div>

        {unresolved.length > 0 && (
          <Card className="border-danger/30">
            <h2 className="mb-2 text-lg font-bold text-danger">בוטלו ללא חלופה ({unresolved.length})</h2>
            <ul className="flex max-h-64 flex-col gap-1.5 overflow-auto text-sm">
              {unresolved.map((u) => <li key={u.lessonId}>{u.explanation}</li>)}
            </ul>
          </Card>
        )}
        {version && <ResultView rows={rows} classDivision={classDivision} />}
      </div>
    </Shell>
  );
}
