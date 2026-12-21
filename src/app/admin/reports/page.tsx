import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Empty, PageHeader, Shell, Skeleton, StatStrip } from "@/components/ui";
import { PrintButton } from "@/components/PrintButton";
import { AlertsBar } from "@/components/AlertsBar";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { addDays, formatShort, todayIL, weekdayName } from "@/lib/dates";
import { adminNav, teacherSwitch } from "@/lib/nav";
import { EVENT_KINDS, type EventKind } from "@/lib/eventKinds";

// Reports for the school management: what happened in the last 7 or 30 days.
// Changes are counted from the timetable that was actually published to students (the latest published version of each day).
export default function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  return (
    <Suspense fallback={<Shell nav={adminNav}><Skeleton /></Shell>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

type Row = Record<string, unknown>;
const REASON: Record<string, string> = { sick: "מחלה", child_sick: "מחלת ילד", reserve: "מילואים", vacation: "יום בחירה", other: "אחר" };

async function Content({ searchParams }: { searchParams: PageProps<"/admin/reports">["searchParams"] }) {
  await connection();
  const user = await requireAdmin();
  const sp = await searchParams;
  const month = sp.range === "month";
  const to = todayIL();
  const from = addDays(to, month ? -29 : -6);

  const [reasons, topAbsent, statuses, topSubs, perDay, declines, pending, items, absentN] = await Promise.all([
    sql`select reason, count(*)::int as days, count(distinct teacher_id)::int as teachers from absences
        where status = 'active' and date between ${from}::date and ${to}::date group by reason order by days desc`,
    sql`select t.full_name as name, count(*)::int as n from absences a join teachers t on t.id = a.teacher_id
        where a.status = 'active' and a.reason <> 'vacation' and a.date between ${from}::date and ${to}::date
        group by t.full_name order by n desc, t.full_name limit 5`,
    sql`with v as (select distinct on (date) id from schedule_versions where status = 'published' and date between ${from}::date and ${to}::date order by date, id desc)
        select count(*) filter (where d.status = 'substitute')::int as subs, count(*) filter (where d.status = 'cancelled')::int as cancelled,
               count(*) filter (where d.status = 'moved')::int as moved,
               count(*) filter (where d.status <> 'cancelled' and d.room_id is distinct from l.room_id)::int as rooms
        from daily_lessons d join v on v.id = d.version_id join lessons l on l.id = d.lesson_id`,
    sql`with v as (select distinct on (date) id from schedule_versions where status = 'published' and date between ${from}::date and ${to}::date order by date, id desc)
        select t.full_name as name, count(*)::int as n from daily_lessons d join v on v.id = d.version_id join teachers t on t.id = d.teacher_id
        where d.status = 'substitute' group by t.full_name order by n desc, t.full_name limit 5`,
    sql`with days as (select generate_series(${from}::date, ${to}::date, interval '1 day')::date as date),
             v as (select distinct on (date) id, date from schedule_versions where status = 'published' and date between ${from}::date and ${to}::date order by date, id desc)
        select days.date::text as date,
               (select count(distinct a.teacher_id)::int from absences a where a.status = 'active' and a.date = days.date) as absent,
               (select count(*)::int from daily_lessons d join v on v.id = d.version_id where v.date = days.date and d.status = 'substitute') as subs,
               (select count(*)::int from daily_lessons d join v on v.id = d.version_id where v.date = days.date and d.status = 'cancelled') as cancelled,
               exists (select 1 from v where v.date = days.date) as published
        from days where extract(dow from days.date) <> 6 order by days.date desc`,
    sql`select count(*)::int as n from substitution_declines where date between ${from}::date and ${to}::date`,
    sql`select count(*)::int as n from school_events where status = 'pending' and date >= ${to}::date`,
    // Every test / assignment / event of the period with its details: from this app, and from the school's old notice board.
    sql`select * from (
          select e.date::text as date, e.kind, e.title as text, coalesce(t.full_name, '') as teacher,
                 case when e.scope = 'school' then 'כל בית הספר'
                      else (select string_agg(x.name, ', ') from (select name from classes where id = any(e.target_ids) union all select 'שכבה ' || name from grades where id = any(e.target_ids)) x) end as target,
                 coalesce(e.starts, '') as starts
          from school_events e left join teachers t on t.id = e.teacher_id
          where e.status = 'approved' and e.date between ${from}::date and ${to}::date
          union all
          select n.date::text, case when n.tab = 'exams' then 'exam' else 'event' end, n.text, '', string_agg(distinct c.name, ', '), lpad(coalesce(n.period_from, 0)::text, 2, '0')
          from change_notices n left join classes c on c.id = n.class_id
          where n.tab in ('exams', 'events') and n.date between ${from}::date and ${to}::date
          group by n.date, n.tab, n.text, n.period_from
        ) x order by date desc, starts`,
    sql`select count(distinct teacher_id)::int as n from absences where status = 'active' and date between ${from}::date and ${to}::date`,
  ]);

  const s = (statuses as Row[])[0] ?? {};
  const subs = (s.subs as number) ?? 0, cancelled = (s.cancelled as number) ?? 0;
  const absenceDays = (reasons as Row[]).reduce((n, r) => n + (r.days as number), 0);
  const distinctAbsent = (absentN as Row[])[0].n as number;
  const list = items as Row[];
  const count = (k: string) => list.filter((i) => i.kind === k).length;
  const coverage = subs + cancelled ? Math.round((subs / (subs + cancelled)) * 100) : null;
  const seg = (on: boolean) => `rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${on ? "bg-card text-primary shadow-[0_0_0_1px_var(--color-line)]" : "text-muted hover:text-fg"}`;
  const days = perDay as Row[];
  const activeDays = days.filter((d) => (d.absent as number) || (d.subs as number) || (d.cancelled as number));

  return (
    <Shell nav={adminNav} who={user.name} switchTo={teacherSwitch(user)} wide>
      <div className="flex flex-col gap-5">
        <PageHeader title="דוחות" sub={<>מה קרה ב{month ? "30" : "7"} הימים האחרונים: <span className="tnum">{formatShort(from)}</span> עד <span className="tnum">{formatShort(to)}</span></>}>
          <nav aria-label="תקופה" className="flex rounded-lg border border-line bg-bg p-0.5 print:hidden">
            <Link href="/admin/reports" aria-current={!month ? "page" : undefined} className={seg(!month)}>שבוע אחרון</Link>
            <Link href="/admin/reports?range=month" aria-current={month ? "page" : undefined} className={seg(month)}>חודש אחרון</Link>
          </nav>
          <PrintButton />
        </PageHeader>
        <AlertsBar kind="admin" />

        <StatStrip items={[
          ["ימי היעדרות", absenceDays],
          ["מורים שנעדרו", distinctAbsent],
          ["שיעורים עם מחליף", subs],
          ["שיעורים שבוטלו", cancelled],
          ["אחוז כיסוי", coverage === null ? "אין נתונים" : `${coverage}%`],
        ]} />
        <p className="-mt-3 text-xs text-muted">אחוז כיסוי: מתוך השיעורים של מורים נעדרים, כמה קיבלו מחליף ולא בוטלו. נספר לפי המערכת שפורסמה לתלמידים.</p>

        <StatStrip items={[
          ["מבחנים", count("exam")],
          ["הגשות עבודה", count("assignment")],
          ["אירועים", count("event")],
          ["שיעורים נוספים", count("lesson")],
          ["בקשות מורים שמחכות", (pending as Row[])[0].n as number],
        ]} />

        <div className="grid gap-4 md:grid-cols-2">
          <section aria-labelledby="r-reasons" className="rounded-xl border border-line bg-card p-4">
            <h2 id="r-reasons" className="mb-2 text-lg font-bold">סיבות היעדרות</h2>
            {(reasons as Row[]).length === 0 ? <Empty>לא דווחו היעדרויות בתקופה הזו.</Empty> : (
              <table className="w-full text-sm">
                <thead><tr className="text-muted"><th className="py-1 text-start font-medium">סיבה</th><th className="py-1 text-end font-medium">ימים</th><th className="py-1 text-end font-medium">מורים</th></tr></thead>
                <tbody>{(reasons as Row[]).map((r) => (
                  <tr key={r.reason as string} className="border-t border-line"><td className="py-1.5">{REASON[r.reason as string] ?? r.reason as string}</td><td className="tnum py-1.5 text-end font-semibold">{r.days as number}</td><td className="tnum py-1.5 text-end">{r.teachers as number}</td></tr>
                ))}</tbody>
              </table>
            )}
          </section>

          <section aria-labelledby="r-changes" className="rounded-xl border border-line bg-card p-4">
            <h2 id="r-changes" className="mb-2 text-lg font-bold">שינויים במערכת</h2>
            <ul className="divide-y divide-line text-sm">
              {[["⇄ מילוי מקום", subs], ["✕ ביטול שיעור", cancelled], ["↕ הזזת שעה", (s.moved as number) ?? 0], ["⌂ שינוי חדר", (s.rooms as number) ?? 0], ["מורים שביקשו לא למלא מקום", (declines as Row[])[0].n as number]].map(([label, n]) => (
                <li key={label as string} className="flex justify-between py-1.5"><span>{label}</span><span className="tnum font-semibold">{n}</span></li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="r-subs" className="rounded-xl border border-line bg-card p-4">
            <h2 id="r-subs" className="text-lg font-bold">מי מילא הכי הרבה מקום</h2>
            <p className="mb-2 text-xs text-muted">כדי לשמור על חלוקה הוגנת בין המורים</p>
            {(topSubs as Row[]).length === 0 ? <Empty>אין מילויי מקום שפורסמו בתקופה הזו.</Empty> : (
              <ol className="divide-y divide-line text-sm">{(topSubs as Row[]).map((t) => (
                <li key={t.name as string} className="flex justify-between py-1.5"><span>{t.name as string}</span><span className="tnum font-semibold">{t.n as number}</span></li>
              ))}</ol>
            )}
          </section>

          <section aria-labelledby="r-absent" className="rounded-xl border border-line bg-card p-4">
            <h2 id="r-absent" className="text-lg font-bold">הכי הרבה ימי היעדרות</h2>
            <p className="mb-2 text-xs text-muted">בלי ימי בחירה</p>
            {(topAbsent as Row[]).length === 0 ? <Empty>לא דווחו היעדרויות בתקופה הזו.</Empty> : (
              <ol className="divide-y divide-line text-sm">{(topAbsent as Row[]).map((t) => (
                <li key={t.name as string} className="flex justify-between py-1.5"><span>{t.name as string}</span><span className="tnum font-semibold">{t.n as number}</span></li>
              ))}</ol>
            )}
          </section>
        </div>

        <section aria-labelledby="r-days" className="overflow-hidden rounded-xl border border-line bg-card">
          <h2 id="r-days" className="border-b border-line px-4 py-3 text-lg font-bold">יום אחרי יום</h2>
          {activeDays.length === 0 ? <div className="p-4"><Empty>לא היו היעדרויות או שינויים בתקופה הזו.</Empty></div> : (
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead className="bg-bg text-muted"><tr>
                  <th className="px-4 py-2 text-start font-medium">יום</th><th className="px-3 py-2 text-end font-medium">מורים נעדרים</th>
                  <th className="px-3 py-2 text-end font-medium">עם מחליף</th><th className="px-3 py-2 text-end font-medium">בוטלו</th><th className="px-4 py-2 text-start font-medium">מצב</th>
                </tr></thead>
                <tbody>{activeDays.map((d) => (
                  <tr key={d.date as string} className="border-t border-line">
                    <td className="px-4 py-2">{weekdayName(d.date as string)}, <span className="tnum">{formatShort(d.date as string)}</span></td>
                    <td className="tnum px-3 py-2 text-end">{d.absent as number}</td>
                    <td className="tnum px-3 py-2 text-end">{d.subs as number}</td>
                    <td className={`tnum px-3 py-2 text-end ${(d.cancelled as number) ? "font-semibold text-danger" : ""}`}>{d.cancelled as number}</td>
                    <td className="px-4 py-2 text-muted">{d.published ? "פורסם לתלמידים" : (d.absent as number) ? "לא פורסם עדכון" : ""}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>

        <section aria-labelledby="r-events" className="overflow-hidden rounded-xl border border-line bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h2 id="r-events" className="text-lg font-bold">מבחנים, הגשות ואירועים בתקופה</h2>
            {((pending as Row[])[0].n as number) > 0 && (
              <Link href="/admin/events" className="text-sm font-semibold text-primary underline-offset-2 hover:underline print:hidden">{(pending as Row[])[0].n as number} בקשות של מורים מחכות לאישור</Link>
            )}
          </div>
          {list.length === 0 ? <div className="p-4"><Empty>לא היו מבחנים, הגשות או אירועים בתקופה הזו.</Empty></div> : (
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="bg-bg text-muted"><tr>
                  <th className="px-4 py-2 text-start font-medium">יום</th><th className="px-3 py-2 text-start font-medium">סוג</th>
                  <th className="px-3 py-2 text-start font-medium">מה</th><th className="px-3 py-2 text-start font-medium">למי</th><th className="px-4 py-2 text-start font-medium">מורה</th>
                </tr></thead>
                <tbody>{list.map((i, k) => {
                  const kind = EVENT_KINDS[i.kind as EventKind];
                  return (
                    <tr key={k} className="border-t border-line align-top">
                      <td className="whitespace-nowrap px-4 py-2">{weekdayName(i.date as string)}, <span className="tnum">{formatShort(i.date as string)}</span></td>
                      <td className="px-3 py-2"><span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${kind.cls}`}><span aria-hidden>{kind.icon}</span>{kind.text}</span></td>
                      <td className="px-3 py-2">{(i.text as string).replace(/^\d{1,2}\.\d{1,2}\.\d{4},\s*/, "").replace(/\s*\*$/, "")}</td>
                      <td className="px-3 py-2 text-muted">{i.target as string}</td>
                      <td className="px-4 py-2 text-muted">{i.teacher as string}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </Shell>
  );
}
