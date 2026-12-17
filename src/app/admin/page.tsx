import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Badge, Empty, Shell, Skeleton, btn, btnGhost, input } from "@/components/ui";
import { sql } from "@/lib/db";
import { formatShort, formatStamp, isSchoolDay, nextSchoolDay, todayIL, weekdayName } from "@/lib/dates";
import { adminNav } from "@/lib/nav";
import { requireAdmin } from "@/lib/auth";
import { versionRows, type ViewRow } from "@/lib/schedule/run";
import { classifyRow, dayCounts, dayState } from "@/lib/schedule/dashboard";
import { markDeclineHandled } from "./people-actions";
import { publish, recompute } from "./actions";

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
  divisions: string[]; open: boolean; href: string; action: string; declineId?: number;
};

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

async function Dashboard({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  await connection();
  const user = await requireAdmin();
  const sp = await searchParams;
  const today = todayIL();
  const next = nextSchoolDay();
  const dateParam = str(sp.date);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && isSchoolDay(dateParam) ? dateParam : next;
  const div = str(sp.div) === "middle" || str(sp.div) === "high" ? str(sp.div) : "";
  const showAll = sp.show === "all";

  const [absences, versions, bells, declines] = await Promise.all([
    sql`select a.teacher_id, a.period_from, a.period_to from absences a where a.date = ${date} and a.status = 'active'`,
    sql`select id, status, summary, created_at, updated_at, published_at from schedule_versions
        where date = ${date} and status in ('draft','published') order by id desc limit 1`,
    sql`select period, starts as s, ends as e from bell_times`,
    sql`select x.id, x.teacher_id, x.lesson_id, x.period, x.subject, x.class_names, x.reason, t.full_name as name
        from substitution_declines x join teachers t on t.id = x.teacher_id where x.status = 'open' and x.date = ${date}`,
  ]);
  const time = new Map((bells as R[]).map((b) => [b.period as number, `${b.s}–${b.e}`]));
  const version = versions[0] as R | undefined;
  const rows: ViewRow[] = version ? await versionRows(version.id as number) : [];
  const absentTeachers = new Set((absences as R[]).map((a) => a.teacher_id as string)).size;

  // Lessons of absent teachers that nobody has handled yet: not in the working version,
  // or still taught there by the absent teacher (an absence reported after the draft was made).
  const vid = (version?.id as number | undefined) ?? 0;
  const affected = absences.length
    ? ((await sql`
        select l.id, l.period, s.name as subject, string_agg(distinct c.name, ', ') as classes, (array_agg(c.id))[1] as class_id,
               array_agg(distinct g.division_id) as divisions
        from absences a join lessons l on l.teacher_id = a.teacher_id and l.is_active and l.day = extract(dow from ${date}::date)
          and l.period between a.period_from and a.period_to
        join subjects s on s.id = l.subject_id join lesson_classes lc on lc.lesson_id = l.id
        join classes c on c.id = lc.class_id join grades g on g.id = c.grade_id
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
      declineId: d.id as number,
    })),
    ...affected.map((l) => ({
      key: `a${l.id}`, period: l.period as number, time: time.get(l.period as number) ?? "", classes: l.classes as string,
      subject: l.subject as string, problem: "המורה נעדר/ת, אין עדיין פתרון", divisions: (l.divisions as string[]) ?? [], open: true,
      href: lessonHref(l.id as string, l.class_id as string, true), action: "בחירת מחליף",
    })),
    ...rows.flatMap((r) => {
      if (affectedIds.has(r.lessonId)) return [];
      const k = classifyRow(r);
      if (!k) return [];
      const p = r.period ?? r.originalPeriod;
      return [{
        key: `r${r.lessonId}`, period: p, time: time.get(p) ?? "", classes: r.classNames.join(", "), subject: r.subject, problem: k.problem,
        divisions: r.divisionIds, open: k.open, href: lessonHref(r.lessonId, r.classIds[0], k.open), action: k.open ? "בחירת מחליף" : "צפייה בשיעור",
      }];
    }),
  ].sort((a, b) => Number(b.open) - Number(a.open) || a.period - b.period);

  const vStatus = (version?.status as "draft" | "published" | undefined) ?? null;
  const violations = Number((version?.summary as R | undefined)?.violations ?? 0);
  const { open: openCount, handled: handledCount, pending: pendingPublish } = dayCounts({ rows, affected: affected.length, declines: declines.length, versionStatus: vStatus });
  const state = dayState({ versionStatus: vStatus, absences: absences.length, open: openCount, violations });
  const visible = todos.filter((t) => (showAll || t.open) && (!div || t.divisions.length === 0 || t.divisions.includes(div)));
  const link = (q: Record<string, string>) => `/admin?${new URLSearchParams({ date, ...(div ? { div } : {}), ...(showAll ? { show: "all" } : {}), ...q })}`;
  const chip = (on: boolean) => `rounded-lg px-3 py-1.5 text-sm font-semibold ${on ? "bg-primary text-white" : "border border-line bg-card hover:border-primary"}`;

  return (
    <Shell nav={adminNav} who={user.name} switchTo={{ href: "/teacher", label: "המערכת האישית שלי" }} wide>
      <div className="flex flex-col gap-4">
        {/* 1. Which day, and what state it is in */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">{weekdayName(date)} · {formatShort(date)}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
              <Badge tone={state.tone}>{state.label}</Badge>
              {version && <span>עודכן {formatStamp(version.updated_at as string)}</span>}
              {version?.published_at ? <span>· פורסם {formatStamp(version.published_at as string)}</span> : version ? <span>· הפרסום לתלמידים מתוכנן ל-21:30, ידנית</span> : null}
            </p>
          </div>
          <nav aria-label="בחירת יום" className="flex flex-wrap items-center gap-2">
            {isSchoolDay(today) && <Link href={`/admin?date=${today}`} className={chip(date === today)}>היום</Link>}
            <Link href={`/admin?date=${next}`} className={chip(date === next)}>יום הלימודים הבא</Link>
            <form className="flex items-center gap-1.5">
              <label className="sr-only" htmlFor="dash-date">תאריך אחר</label>
              <input id="dash-date" type="date" name="date" defaultValue={date} className={input + " !min-h-9 !w-auto !py-1 text-sm"} />
              <button className={btnGhost + " !min-h-9 px-3 py-1 text-sm"}>הצגה</button>
            </form>
          </nav>
        </div>

        {typeof sp.error === "string" && <p role="alert" className="rounded-xl bg-danger-soft p-3 text-danger">{sp.error}</p>}
        {sp.published && <p role="status" className="rounded-xl bg-success-soft p-3 text-success">המערכת פורסמה. תלמידים ומורים רואים אותה עכשיו.</p>}
        {sp.computed && <p role="status" className="rounded-xl bg-success-soft p-3 text-success">נשמרה טיוטה עם הצעות לשיעורים הפתוחים. התלמידים לא רואים אותה עד הפרסום.</p>}

        {/* 2. Four numbers, each opens its list */}
        <dl className="grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-card sm:grid-cols-4">
          {[
            ["מורים נעדרים", absentTeachers, `/admin/absences?date=${date}`, "כל דיווח פעיל על היעדרות ביום הזה"],
            ["דורשים טיפול", openCount, link({ show: "" }) + "#todo", "שיעורים בלי פתרון ובקשות של מחליפים"],
            ["טופלו", handledCount, link({ show: "all" }) + "#todo", "מילוי מקום, הזזה או שינוי חדר, כולל שינויים ידניים"],
            ["ממתינים לפרסום", pendingPublish, `/admin/changes?date=${date}`, "שינויים בטיוטה שהתלמידים עוד לא רואים"],
          ].map(([label, n, href, help], i) => (
            <Link key={label as string} href={href as string} title={help as string}
              className={`block p-4 hover:bg-primary-soft ${i % 2 ? "border-s border-line" : ""} ${i > 1 ? "border-t border-line sm:border-t-0" : ""} ${i > 0 ? "sm:border-s" : ""}`}>
              <dt className="text-sm text-muted">{label as string}</dt>
              <dd className={`text-3xl font-bold ${label === "דורשים טיפול" && (n as number) > 0 ? "text-danger" : ""}`}>{n as number}</dd>
            </Link>
          ))}
        </dl>

        {/* 3. Next action */}
        {(absences.length > 0 || version) && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card p-3">
            {!version && (
              <form action={recompute}>
                <input type="hidden" name="date" value={date} />
                <button className={btn}>הצעת פתרונות לשיעורים הפתוחים</button>
              </form>
            )}
            {version?.status === "draft" && (
              <form action={publish}>
                <input type="hidden" name="date" value={date} /><input type="hidden" name="version" value={version.id as number} />
                <button className={btn} disabled={violations > 0} aria-describedby="publish-help">פרסום לתלמידים ולמורים</button>
              </form>
            )}
            <p id="publish-help" className="text-sm text-muted">
              {version?.status === "published" ? "המערכת פורסמה. שינוי נוסף בשיעור יופיע לתלמידים מיד."
                : version ? (violations > 0 ? "אי אפשר לפרסם: יש התנגשות בטיוטה. פתחו את השינויים ותקנו." : "הטיוטה נשמרה. התלמידים יראו אותה רק אחרי פרסום.")
                : "החישוב מציע מחליפים והזזות ושומר טיוטה. שום דבר לא נשלח לפני פרסום."}
            </p>
          </div>
        )}

        {/* 4. The work list */}
        <section id="todo" aria-labelledby="todo-h" className="rounded-2xl border border-line bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-3">
            <h2 id="todo-h" className="text-lg font-bold">{showAll ? "כל השינויים ביום" : "דורש טיפול"}</h2>
            <div className="flex flex-wrap gap-1.5 text-sm">
              <Link href={link({ show: "" })} className={chip(!showAll)}>פתוחים</Link>
              <Link href={link({ show: "all" })} className={chip(showAll)}>הכול</Link>
              <span className="mx-1 w-px bg-line" />
              <Link href={link({ div: "" })} className={chip(!div)}>כל החטיבות</Link>
              <Link href={link({ div: "middle" })} className={chip(div === "middle")}>ביניים</Link>
              <Link href={link({ div: "high" })} className={chip(div === "high")}>עליונה</Link>
            </div>
          </div>
          {visible.length === 0 ? (
            <div className="p-3">
              <Empty>{showAll ? "אין שינויים ביום הזה." : handledCount ? "הכול טופל. אפשר לעבור על השינויים בלשונית \"הכול\"." : "אין שיעורים שדורשים טיפול ביום הזה."}</Empty>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {visible.map((t) => (
                <li key={t.key} className={`flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2.5 ${t.open ? "border-s-4 border-danger" : ""}`}>
                  <span className="w-24 shrink-0 text-sm"><strong>שעה {t.period}</strong><span dir="ltr" className="block text-xs text-muted">{t.time}</span></span>
                  <span className="min-w-0 flex-1">
                    <strong>{t.classes}</strong> · {t.subject}
                    <span className={`block text-sm ${t.open ? "font-medium text-danger" : "text-muted"}`}>{t.open ? "⚠ " : "✓ "}{t.problem}</span>
                  </span>
                  <span className="flex gap-2">
                    <Link href={t.href} className={(t.open ? btn : btnGhost) + " !min-h-10 px-4 py-1 text-sm"}>{t.action}</Link>
                    {t.declineId && (
                      <form action={markDeclineHandled}><input type="hidden" name="id" value={t.declineId} />
                        <button className={btnGhost + " !min-h-10 px-3 py-1 text-sm"} aria-label={`סימון הבקשה של שעה ${t.period} כטופלה`}>טופל</button>
                      </form>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <p className="text-sm text-muted">
          כללי מילוי מקום לכל חטיבה נמצאים ב<Link href="/admin/settings" className="text-primary underline">הגדרות בית הספר</Link>.
          {version && <> השוואה מלאה של לפני ואחרי: <Link href={`/admin/changes?date=${date}`} className="text-primary underline">פירוט השינויים</Link>.</>}
        </p>
      </div>
    </Shell>
  );
}
