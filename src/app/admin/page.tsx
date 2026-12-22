import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Notice, Shell, Skeleton, StateTag, btn, btnGhostSm, btnSm, input, type StateKey } from "@/components/ui";
import { sql } from "@/lib/db";
import { formatShort, formatStamp, isSchoolDay, nextSchoolDay, todayIL, weekdayName } from "@/lib/dates";
import { adminNav, teacherSwitch } from "@/lib/nav";
import { requireAdmin } from "@/lib/auth";
import { versionRows, type ViewRow } from "@/lib/schedule/run";
import { classifyRow, dayCounts } from "@/lib/schedule/dashboard";
import { markDeclineHandled } from "./people-actions";
import { publish, recompute } from "./actions";
import { AlertsBar } from "@/components/AlertsBar";
import { AutoRefresh } from "@/components/AutoRefresh";

export default function AdminPage({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense fallback={<Shell nav={adminNav} wide><Skeleton /></Shell>}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

type R = Record<string, unknown>;
type Todo = {
  key: string; period: number; time: string; classes: string; subject: string; problem: string;
  divisions: string[]; open: boolean; href: string; action: string; declineId?: number; state: StateKey;
};

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

async function Dashboard({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  await connection();
  const user = await requireAdmin();
  const sp = await searchParams;
  const today = todayIL();
  const next = nextSchoolDay();
  const dateParam = str(sp.date);
  // No day chosen: open the first day (today or later) where an absent teacher's lessons still need a substitute,
  // so an absence reported for today is not hidden behind the default "next school day". Otherwise the next school day.
  let date = /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && isSchoolDay(dateParam) ? dateParam : "";
  if (!date) {
    const open = (await sql`
      select distinct a.date::text as date
      from absences a join lessons l on l.teacher_id = a.teacher_id and l.is_active and l.day = extract(dow from a.date)
        and l.period between a.period_from and a.period_to
      left join schedule_versions v on v.date = a.date and v.status = 'published'
      left join daily_lessons d on d.version_id = v.id and d.lesson_id = l.id
      where a.status = 'active' and a.date >= ${today}::date
        and (d.lesson_id is null or (d.teacher_id = a.teacher_id and d.status <> 'cancelled'))
      order by 1 limit 1`) as R[];
    date = (open[0]?.date as string | undefined) ?? next;
  }
  const div = str(sp.div) === "middle" || str(sp.div) === "high" ? str(sp.div) : "";
  const showAll = sp.show === "all";

  const [absences, versions, bells, declines, requests] = await Promise.all([
    sql`select a.teacher_id, a.period_from, a.period_to from absences a where a.date = ${date} and a.status = 'active'`,
    sql`select id, status, summary, created_at, updated_at, published_at from schedule_versions
        where date = ${date} and status in ('draft','published') order by id desc limit 1`,
    sql`select period, starts as s, ends as e from bell_times`,
    sql`select x.id, x.teacher_id, x.lesson_id, x.period, x.subject, x.class_names, x.reason, t.full_name as name
        from substitution_declines x join teachers t on t.id = x.teacher_id where x.status = 'open' and x.date = ${date}`,
    sql`select count(*)::int as n from school_events where status = 'pending' and date >= ${today}::date`,
  ]);
  const waiting = (requests as R[])[0].n as number;
  // active absence reports (today or later) on days other than the one displayed
  const otherDays = (await sql`
    select a.date::text as date, count(distinct a.teacher_id)::int as n from absences a
    where a.status = 'active' and a.date >= ${today}::date and a.date <> ${date}::date
    group by a.date order by a.date`) as R[];
  const time = new Map((bells as R[]).map((b) => [b.period as number, `${b.s}–${b.e}`]));
  const version = versions[0] as R | undefined;
  const rows: ViewRow[] = version ? await versionRows(version.id as number) : [];
  const absentTeachers = new Set((absences as R[]).map((a) => a.teacher_id as string)).size;

  // Lessons of absent teachers that nobody has handled yet: not in the working version,
  // or still taught there by the absent teacher (an absence reported after the draft was made).
  const vid = (version?.id as number | undefined) ?? 0;
  const affected = absences.length
    ? ((await sql`
        select l.id, l.period, s.name as subject, min(ta.full_name) as teacher, string_agg(distinct c.name, ', ') as classes, (array_agg(c.id))[1] as class_id,
               array_agg(distinct g.division_id) as divisions
        from absences a join lessons l on l.teacher_id = a.teacher_id and l.is_active and l.day = extract(dow from ${date}::date)
          and l.period between a.period_from and a.period_to
        join subjects s on s.id = l.subject_id join lesson_classes lc on lc.lesson_id = l.id
        join classes c on c.id = lc.class_id join grades g on g.id = c.grade_id
        join teachers ta on ta.id = a.teacher_id
        left join daily_lessons d on d.version_id = ${vid} and d.lesson_id = l.id
        where a.date = ${date} and a.status = 'active'
          and (d.lesson_id is null or (d.teacher_id = a.teacher_id and d.status <> 'cancelled'))
        group by l.id, s.name order by l.period`) as R[])
    : [];

  const affectedIds = new Set(affected.map((l) => l.id as string));
  const lessonHref = (lessonId: string, classId: string, sub: boolean) =>
    `/admin/schedules?view=class&mode=day&date=${date}&id=${classId}&edit=${lessonId}${sub ? "&sub=1" : ""}`;

  const todos: Todo[] = [
    ...(declines as R[]).map((d) => ({
      key: `d${d.id}`, period: d.period as number, time: time.get(d.period as number) ?? "", classes: d.class_names as string,
      subject: d.subject as string, problem: `${d.name} לא יכול/ה למלא מקום (${d.reason})`, divisions: [], open: true,
      href: `/admin/schedules?view=teacher&mode=day&date=${date}&id=${d.teacher_id}&edit=${d.lesson_id}&sub=1`, action: "בחירת מחליף אחר",
      declineId: d.id as number, state: "substitute" as StateKey,
    })),
    ...affected.map((l) => ({
      key: `a${l.id}`, period: l.period as number, time: time.get(l.period as number) ?? "", classes: l.classes as string,
      subject: l.subject as string, problem: `${l.teacher} נעדר/ת, אין עדיין מחליף`, divisions: (l.divisions as string[]) ?? [], open: true,
      href: lessonHref(l.id as string, l.class_id as string, false), action: "טיפול",
      state: "regular" as StateKey,
    })),
    ...rows.flatMap((r) => {
      if (affectedIds.has(r.lessonId)) return [];
      const k = classifyRow(r);
      if (!k) return [];
      const p = r.period ?? r.originalPeriod;
      return [{
        key: `r${r.lessonId}`, period: p, time: time.get(p) ?? "", classes: r.classNames.join(", "), subject: r.subject, problem: k.problem,
        divisions: r.divisionIds, open: k.open, href: lessonHref(r.lessonId, r.classIds[0], false), action: k.open ? "טיפול" : "פתיחה",
        state: (r.status === "cancelled" ? "cancelled" : r.status === "substitute" ? "substitute" : r.status === "moved" ? "moved" : "room") as StateKey,
      }];
    }),
  ].sort((a, b) => Number(b.open) - Number(a.open) || a.period - b.period);

  const vStatus = (version?.status as "draft" | "published" | undefined) ?? null;
  const violations = Number((version?.summary as R | undefined)?.violations ?? 0);
  const { open: openCount, handled: handledCount, pending: pendingPublish } = dayCounts({ rows, affected: affected.length, declines: declines.length, versionStatus: vStatus });
  const visible = todos.filter((t) => (showAll || t.open) && (!div || t.divisions.length === 0 || t.divisions.includes(div)));
  const link = (q: Record<string, string>) => `/admin?${new URLSearchParams({ date, ...(div ? { div } : {}), ...(showAll ? { show: "all" } : {}), ...q })}`;
  const seg = (on: boolean) => `rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${on ? "bg-card text-primary shadow-[0_0_0_1px_var(--color-line)]" : "text-muted hover:text-fg"}`;
  const chip = (on: boolean) => `rounded-full px-3 py-1 text-sm font-medium transition-colors ${on ? "bg-primary text-white" : "text-muted hover:bg-primary-soft hover:text-primary-strong"}`;
  const nothing = !version && absences.length === 0 && declines.length === 0;
  const stats: [string, number, string, boolean][] = [
    ["דורשים טיפול", openCount, link({ show: "" }) + "#todo", openCount > 0],
    ["מורים נעדרים", absentTeachers, `/admin/absences?date=${date}`, false],
    ["טופלו", handledCount, link({ show: "all" }) + "#todo", false],
    ["ממתינים לפרסום", pendingPublish, `/admin/changes?date=${date}`, false],
  ];

  return (
    <Shell nav={adminNav} who={user.name} switchTo={teacherSwitch(user)} wide>
      <AutoRefresh seconds={30} />
      <div className="flex flex-col gap-4">
        {/* 1. Which day */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-muted">{date === today ? "היום" : date === next ? "יום הלימודים הבא" : "יום שנבחר"}</p>
            <h1 className="text-2xl font-bold sm:text-3xl">{weekdayName(date)}, <span className="tnum">{formatShort(date)}</span></h1>
          </div>
          <nav aria-label="בחירת יום" className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-line bg-bg p-0.5">
              {isSchoolDay(today) && <Link href={`/admin?date=${today}`} aria-current={date === today ? "page" : undefined} className={seg(date === today)}>היום</Link>}
              <Link href={`/admin?date=${next}`} aria-current={date === next ? "page" : undefined} className={seg(date === next)}>יום הלימודים הבא</Link>
            </div>
            <form className="flex items-center gap-1.5">
              <label className="sr-only" htmlFor="dash-date">תאריך אחר</label>
              <input id="dash-date" type="date" name="date" defaultValue={date} className={input + " !min-h-9 !w-auto !py-1 text-sm"} />
              <button className={btnGhostSm}>הצגה</button>
            </form>
          </nav>
        </div>

        <AlertsBar kind="admin" />
        {typeof sp.error === "string" && <Notice tone="danger">{sp.error}</Notice>}
        {sp.published && <Notice tone="success">המערכת פורסמה. תלמידים ומורים רואים אותה עכשיו.</Notice>}
        {sp.computed && <Notice tone="success">נשמרה טיוטה עם הצעות לשיעורים הפתוחים. התלמידים לא רואים אותה עד הפרסום.</Notice>}
        {otherDays.length > 0 && (
          <Notice tone="warn">
            <span className="font-semibold">יש היעדרויות מדווחות בימים אחרים: </span>
            {otherDays.map((o, i) => (
              <span key={o.date as string}>
                {i > 0 && " · "}
                <Link href={"/admin?date=" + (o.date as string)} className="font-semibold text-primary underline underline-offset-2">
                  {weekdayName(o.date as string)} {formatShort(o.date as string)} ({o.n as number})
                </Link>
              </span>
            ))}
          </Notice>
        )}
        {waiting > 0 && (
          <Notice tone="warn" action={<Link href="/admin/events" className={btnGhostSm}>לאישור</Link>}>
            {waiting === 1 ? "מורה ביקש/ה להוסיף מבחן או מטלה, וזה מחכה לאישור שלך." : `${waiting} בקשות של מורים (מבחנים ומטלות) מחכות לאישור שלך.`}
          </Notice>
        )}

        {/* 2. Publishing state: one strip, the action on its end */}
        {nothing ? (
          <p className="rounded-lg border border-line bg-card px-4 py-3 text-sm"><span className="font-semibold">אין שינויים ליום הזה.</span> <span className="text-muted">אין היעדרויות מדווחות, והתלמידים רואים את המערכת הקבועה.</span></p>
        ) : (
          <div className={`flex flex-col items-stretch gap-x-4 gap-y-2.5 rounded-lg border bg-card px-4 py-3 sm:flex-row sm:items-center ${vStatus === "draft" ? "draft-frame border-transparent" : "border-line"}`}>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
              {vStatus === "published" ? <StateTag state="published" /> : vStatus === "draft" ? <StateTag state="draft" text="טיוטה, טרם פורסמה" /> : <StateTag state="regular" text="עוד לא טופל" />}
              <span className="text-sm text-muted">
                {vStatus === "published" ? <>פורסם {formatStamp(version!.published_at as string)}. שינוי נוסף בשיעור מגיע לתלמידים מיד.</>
                  : vStatus === "draft" ? (violations > 0 ? "אי אפשר לפרסם: יש התנגשות בטיוטה. פתחו את פירוט השינויים ותקנו." : <>עודכן {formatStamp(version!.updated_at as string)}. התלמידים רואים את המערכת הקודמת עד הפרסום (מתוכנן ל־21:30, ידנית).</>)
                  : "יש היעדרויות. אפשר לקבל הצעות לכל השיעורים, או לטפל בכל שיעור ברשימה."}
              </span>
            </div>
            {vStatus === "draft" && (
              <form action={publish}>
                <input type="hidden" name="date" value={date} /><input type="hidden" name="version" value={version!.id as number} />
                <button className={btn} disabled={violations > 0}>פרסום לתלמידים ולמורים</button>
              </form>
            )}
            {!version && absences.length > 0 && (
              <form action={recompute}>
                <input type="hidden" name="date" value={date} />
                <button className={btn}>הצעת פתרונות לכל השיעורים</button>
              </form>
            )}
          </div>
        )}

        {/* 3. Four numbers, each opens the list it counts */}
        {!nothing && (
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4">
            {stats.map(([label, n, href, alert]) => (
              <Link key={label} href={href} className="flex items-baseline gap-2 bg-card px-4 py-2.5 transition-colors hover:bg-primary-soft">
                <dd className={`tnum text-2xl font-bold ${alert ? "text-danger" : ""}`}>{n}</dd>
                <dt className="text-sm text-muted">{label}</dt>
              </Link>
            ))}
          </dl>
        )}

        {/* 4. The work list */}
        {!nothing && (
          <section id="todo" aria-labelledby="todo-h" className="overflow-hidden rounded-lg border border-line bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
              <h2 id="todo-h" className="text-lg font-bold">{showAll ? "כל השינויים ביום" : "דורש טיפול"}</h2>
              <div className="flex flex-wrap items-center gap-1">
                <Link href={link({ show: "" })} aria-current={!showAll ? "true" : undefined} className={chip(!showAll)}>פתוחים</Link>
                <Link href={link({ show: "all" })} aria-current={showAll ? "true" : undefined} className={chip(showAll)}>הכול</Link>
                <span aria-hidden className="mx-1.5 h-5 w-px bg-line" />
                <Link href={link({ div: "" })} aria-current={!div ? "true" : undefined} className={chip(!div)}>כל החטיבות</Link>
                <Link href={link({ div: "middle" })} aria-current={div === "middle" ? "true" : undefined} className={chip(div === "middle")}>ביניים</Link>
                <Link href={link({ div: "high" })} aria-current={div === "high" ? "true" : undefined} className={chip(div === "high")}>עליונה</Link>
              </div>
            </div>
            {visible.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted">
                {showAll ? "אין שינויים ביום הזה." : handledCount ? <>אין מה לטפל בו. <Link href={link({ show: "all" })} className="font-medium text-primary underline underline-offset-2">{handledCount} שינויים שטופלו</Link></> : "אין שיעורים שדורשים טיפול."}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                <li aria-hidden className="hidden grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1.6fr)_7.5rem_auto] gap-4 bg-bg px-4 py-1.5 text-xs font-semibold text-muted md:grid">
                  <span>שעה</span><span>כיתה ומקצוע</span><span>מה קרה</span><span>סטטוס</span><span className="w-28" />
                </li>
                {visible.map((t) => (
                  <li key={t.key} className="grid grid-cols-[5.25rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5 md:grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1.6fr)_7.5rem_auto] md:gap-x-4">
                    <span className="row-span-2 md:row-span-1">
                      <strong className="block">שעה {t.period}</strong>
                      <span dir="ltr" className="tnum block whitespace-nowrap text-end text-xs text-muted">{t.time}</span>
                    </span>
                    <span className="min-w-0"><strong>{t.classes}</strong> <span className="text-muted">{t.subject}</span></span>
                    <span className="col-start-2 row-start-2 min-w-0 text-sm md:col-start-auto md:row-start-auto">{t.problem}</span>
                    <span className="col-start-2 row-start-3 md:col-start-auto md:row-start-auto">
                      {t.open ? <span className="inline-flex items-center gap-1 rounded-md bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger"><span aria-hidden>!</span>פתוח</span> : <StateTag state={t.state} />}
                    </span>
                    <span className="col-start-3 row-span-3 row-start-1 flex flex-col items-stretch gap-1.5 md:col-start-auto md:row-span-1 md:row-start-auto md:w-28 md:flex-row md:justify-end">
                      <Link href={t.href} className={t.open ? btnSm : btnGhostSm} aria-label={`${t.action}: ${t.subject}, ${t.classes}, שעה ${t.period}`}>{t.action}</Link>
                      {t.declineId && (
                        <form action={markDeclineHandled}><input type="hidden" name="id" value={t.declineId} />
                          <button className={btnGhostSm + " w-full"} aria-label={`סימון הבקשה של שעה ${t.period} כטופלה`}>טופל</button>
                        </form>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* 5. Secondary, on demand */}
        <details className="rounded-lg border border-line bg-card">
          <summary className="disclose px-4 py-2.5 text-sm font-semibold">עוד ליום הזה</summary>
          <ul className="flex flex-col gap-1.5 border-t border-line px-4 py-3 text-sm">
            {version && <li><Link href={`/admin/changes?date=${date}`} className="font-medium text-primary underline underline-offset-2">פירוט השינויים, לפני ואחרי</Link> <span className="text-muted">כולל הסבר טכני לכל החלטה של המערכת</span></li>}
            <li><Link href={`/admin/absences?date=${date}`} className="font-medium text-primary underline underline-offset-2">היעדרויות ובקשות חופשה</Link></li>
            <li><Link href="/admin/settings" className="font-medium text-primary underline underline-offset-2">כללי מילוי מקום לכל חטיבה</Link> <span className="text-muted">בהגדרות</span></li>
          </ul>
        </details>
      </div>
    </Shell>
  );
}
