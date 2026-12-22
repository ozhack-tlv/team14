"use client";
import Link from "next/link";
import { Notice, StateTag, btn, btnGhostSm, btnSm, input, type StateKey } from "@/components/ui";
import { dayIndex, formatShort, formatStamp, isSchoolDay, nextSchoolDay, todayIL, weekdayName } from "@/lib/dates";
import { classifyRow, dayCounts } from "@/lib/schedule/dashboard";
import type { ViewRow } from "@/lib/schedule/run";
import { classDivision, className, subjectName, teacherName, versionRows } from "@/app/demo/_lib/core";
import { DemoLoading, DemoShell, adminNav } from "@/app/demo/_lib/ui";
import { markDeclineHandled, publish, recompute } from "./_actions";
import { defaultAdminDate, pendingLessons } from "@/app/demo/_lib/pending";
import { ApproveAllBar, CleanEmpty, PendingList } from "./_pending";
import { ReportedAbsences } from "./_reports";
import { GetForm, Submit, TIMES, useAct, useAdmin, useSP } from "./_parts";

type Todo = {
  key: string; period: number; time: string; classes: string; subject: string; problem: string;
  divisions: string[]; open: boolean; href: string; action: string; declineId?: number; state: StateKey;
};

export default function DemoAdminPage() {
  const s = useAdmin();
  const sp = useSP();
  const act = useAct();
  if (!s) return <DemoLoading nav={adminNav} wide />;
  const { db, user } = s;

  const today = todayIL();
  const next = nextSchoolDay();
  const dateParam = sp.str("date");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && isSchoolDay(dateParam) ? dateParam : defaultAdminDate(db);
  const div = sp.str("div") === "middle" || sp.str("div") === "high" ? sp.str("div") : "";
  const showAll = sp.str("show") === "all";

  const absences = db.absences.filter((a) => a.date === date && a.status === "active");
  const version = [...db.versions].filter((v) => v.date === date && (v.status === "draft" || v.status === "published")).sort((a, b) => b.id - a.id)[0];
  const declines = db.declines.filter((x) => x.status === "open" && x.date === date);
  const waiting = db.events.filter((e) => e.status === "pending" && e.date >= today).length;

  const rows: ViewRow[] = version ? versionRows(db, version.id) : [];
  const absentTeachers = new Set(absences.map((a) => a.teacherId)).size;

  const dow = dayIndex(date);
  const dailyByLesson = new Map(version ? db.daily.filter((d) => d.versionId === version.id).map((d) => [d.lessonId, d]) : []);
  const affectedMap = new Map<string, { id: string; period: number; subject: string; teacher: string; classes: string; classId: string; divisions: string[] }>();
  for (const a of absences) {
    for (const l of db.lessons) {
      if (!l.isActive || l.teacherId !== a.teacherId || l.day !== dow || l.period < a.periodFrom || l.period > a.periodTo) continue;
      const d = dailyByLesson.get(l.id);
      if (d && !(d.teacherId === a.teacherId && d.status !== "cancelled")) continue;
      if (!affectedMap.has(l.id)) {
        const cNames = [...new Set(l.classIds.map(className))].join(", ");
        const divs = [...new Set(l.classIds.map(classDivision))];
        affectedMap.set(l.id, {
          id: l.id, period: l.period, subject: subjectName(l.subjectId),
          teacher: teacherName(db, a.teacherId) ?? "", classes: cNames, classId: l.classIds[0], divisions: divs,
        });
      }
    }
  }
  const affected = [...affectedMap.values()].sort((a, b) => a.period - b.period);
  const pending = pendingLessons(db, date);
  const pendingIds = new Set(pending.map((l) => l.lessonId));
  const affectedIds = new Set([...affected.map((l) => l.id), ...pendingIds]);
  const lessonHref = (lessonId: string, classId: string, sub: boolean) =>
    `/demo/admin/schedules?view=class&mode=day&date=${date}&id=${classId}&edit=${lessonId}${sub ? "&sub=1" : ""}`;

  const todos: Todo[] = [
    ...declines.map((d) => ({
      key: `d${d.id}`, period: d.period, time: TIMES.get(d.period) ?? "", classes: d.classNames,
      subject: d.subject, problem: `${teacherName(db, d.teacherId) ?? ""} לא יכול/ה למלא מקום (${d.reason})`, divisions: [], open: true,
      href: `/demo/admin/schedules?view=teacher&mode=day&date=${date}&id=${d.teacherId}&edit=${d.lessonId}&sub=1`, action: "בחירת מחליף אחר",
      declineId: d.id, state: "substitute" as StateKey,
    })),
    ...affected.filter((l) => !pendingIds.has(l.id)).map((l) => ({
      key: `a${l.id}`, period: l.period, time: TIMES.get(l.period) ?? "", classes: l.classes,
      subject: l.subject, problem: `${l.teacher} נעדר/ת, אין עדיין מחליף`, divisions: l.divisions, open: true,
      href: lessonHref(l.id, l.classId, false), action: "טיפול",
      state: "regular" as StateKey,
    })),
    ...rows.flatMap((r) => {
      if (affectedIds.has(r.lessonId)) return [];
      const k = classifyRow(r);
      if (!k) return [];
      const p = r.period ?? r.originalPeriod;
      return [{
        key: `r${r.lessonId}`, period: p, time: TIMES.get(p) ?? "", classes: r.classNames.join(", "), subject: r.subject, problem: k.problem,
        divisions: r.divisionIds, open: k.open, href: lessonHref(r.lessonId, r.classIds[0], false), action: k.open ? "טיפול" : "פתיחה",
        state: (r.status === "cancelled" ? "cancelled" : r.status === "substitute" ? "substitute" : r.status === "moved" ? "moved" : "room") as StateKey,
      }];
    }),
  ].sort((a, b) => Number(b.open) - Number(a.open) || a.period - b.period);

  const vStatus = version?.status === "draft" || version?.status === "published" ? version.status : null;
  const violations = Number(version?.summary?.violations ?? 0);
  const { open: openCount, handled: handledCount, pending: pendingPublish } = dayCounts({ rows, affected: affected.length, declines: declines.length, versionStatus: vStatus });
  const visible = todos.filter((t) => (showAll || t.open) && (!div || t.divisions.length === 0 || t.divisions.includes(div)));
  const link = (q: Record<string, string>) => `/demo/admin?${new URLSearchParams({ date, ...(div ? { div } : {}), ...(showAll ? { show: "all" } : {}), ...q })}`;
  const seg = (on: boolean) => `rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${on ? "bg-card text-primary shadow-[0_0_0_1px_var(--color-line)]" : "text-muted hover:text-fg"}`;
  const chip = (on: boolean) => `rounded-full px-3 py-1 text-sm font-medium transition-colors ${on ? "bg-primary text-white" : "text-muted hover:bg-primary-soft hover:text-primary-strong"}`;
  const nothing = !version && absences.length === 0 && declines.length === 0;
  const stats: [string, number, string, boolean][] = [
    ["דורשים טיפול", openCount, link({ show: "" }) + "#todo", openCount > 0],
    ["מורים נעדרים", absentTeachers, `/demo/admin/absences?date=${date}`, false],
    ["טופלו", handledCount, link({ show: "all" }) + "#todo", false],
    ["ממתינים לפרסום", pendingPublish, `/demo/admin/changes?date=${date}`, false],
  ];
  const errMsg = sp.str("error");

  return (
    <DemoShell nav={adminNav} who={user.name} wide>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-muted">{date === today ? "היום" : date === next ? "יום הלימודים הבא" : "יום שנבחר"}</p>
            <h1 className="text-2xl font-bold sm:text-3xl">{weekdayName(date)}, <span className="tnum">{formatShort(date)}</span></h1>
          </div>
          <nav aria-label="בחירת יום" className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-line bg-bg p-0.5">
              {isSchoolDay(today) && <Link href={`/demo/admin?date=${today}`} aria-current={date === today ? "page" : undefined} className={seg(date === today)}>היום</Link>}
              <Link href={`/demo/admin?date=${next}`} aria-current={date === next ? "page" : undefined} className={seg(date === next)}>יום הלימודים הבא</Link>
            </div>
            <GetForm className="flex items-center gap-1.5">
              <label className="sr-only" htmlFor="dash-date">תאריך אחר</label>
              <input id="dash-date" type="date" name="date" defaultValue={date} className={input + " !min-h-9 !w-auto !py-1 text-sm"} />
              <button className={btnGhostSm}>הצגה</button>
            </GetForm>
          </nav>
        </div>

        <ReportedAbsences date={date} />

        {pending.length > 0 && (
          <section aria-labelledby="pend-h" className="flex flex-col gap-3">
            <h2 id="pend-h" className="sr-only">שיעורים שמחכים לאישור</h2>
            <ApproveAllBar date={date} count={pending.filter((p) => !div || p.divisions.includes(div)).length} />
            <PendingList date={date} div={div} />
          </section>
        )}
        {pending.length === 0 && declines.length === 0 && affected.length === 0 && <CleanEmpty />}

        {errMsg && <Notice tone="danger">{errMsg}</Notice>}
        {sp.has("published") && <Notice tone="success">המערכת פורסמה. תלמידים ומורים רואים אותה עכשיו.</Notice>}
        {sp.has("computed") && <Notice tone="success">נשמרה טיוטה עם הצעות לשיעורים הפתוחים. התלמידים לא רואים אותה עד הפרסום.</Notice>}
        {waiting > 0 && (
          <Notice tone="warn" action={<Link href="/demo/admin/events" className={btnGhostSm}>לאישור</Link>}>
            {waiting === 1 ? "מורה ביקש/ה להוסיף מבחן או מטלה, וזה מחכה לאישור שלך." : `${waiting} בקשות של מורים (מבחנים ומטלות) מחכות לאישור שלך.`}
          </Notice>
        )}

        {nothing || !version ? null : (
          <div className={`flex flex-col items-stretch gap-x-4 gap-y-2.5 rounded-lg border bg-card px-4 py-3 sm:flex-row sm:items-center ${vStatus === "draft" ? "draft-frame border-transparent" : "border-line"}`}>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
              {vStatus === "published" ? <StateTag state="published" /> : vStatus === "draft" ? <StateTag state="draft" text="טיוטה, טרם פורסמה" /> : <StateTag state="regular" text="עוד לא טופל" />}
              <span className="text-sm text-muted">
                {vStatus === "published" ? <>פורסם {formatStamp(version!.publishedAt ?? version!.updatedAt)}. שינוי נוסף בשיעור מגיע לתלמידים מיד.</>
                  : vStatus === "draft" ? (violations > 0 ? "אי אפשר לפרסם: יש התנגשות בטיוטה. פתחו את פירוט השינויים ותקנו." : <>עודכן {formatStamp(version!.updatedAt)}. התלמידים רואים את המערכת הקודמת עד הפרסום.</>)
                  : "יש היעדרויות. אפשר לקבל הצעות לכל השיעורים, או לטפל בכל שיעור ברשימה."}
              </span>
            </div>
            {vStatus === "draft" && (
              <form action={act(publish)}>
                <input type="hidden" name="date" value={date} /><input type="hidden" name="version" value={version!.id} />
                <Submit className={btn} disabled={violations > 0} pendingText="מפרסם…">פרסום לתלמידים ולמורים</Submit>
              </form>
            )}
            {!version && absences.length > 0 && (
              <form action={act(recompute)}>
                <input type="hidden" name="date" value={date} />
                <Submit className={btn} pendingText="מחשב הצעות…">הצעת פתרונות לכל השיעורים</Submit>
              </form>
            )}
          </div>
        )}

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

        {!nothing && visible.length > 0 && (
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
                        <form action={act(markDeclineHandled)}><input type="hidden" name="id" value={t.declineId} />
                          <Submit className={btnGhostSm + " w-full"} aria-label={`סימון הבקשה של שעה ${t.period} כטופלה`}>טופל</Submit>
                        </form>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <details className="rounded-lg border border-line bg-card">
          <summary className="disclose px-4 py-2.5 text-sm font-semibold">עוד ליום הזה</summary>
          <ul className="flex flex-col gap-1.5 border-t border-line px-4 py-3 text-sm">
            {version && <li><Link href={`/demo/admin/changes?date=${date}`} className="font-medium text-primary underline underline-offset-2">פירוט השינויים, לפני ואחרי</Link> <span className="text-muted">כולל הסבר טכני לכל החלטה של המערכת</span></li>}
            <li><Link href={`/demo/admin/absences?date=${date}`} className="font-medium text-primary underline underline-offset-2">היעדרויות ובקשות חופשה</Link></li>
            <li><Link href="/demo/admin/settings" className="font-medium text-primary underline underline-offset-2">כללי מילוי מקום לכל חטיבה</Link> <span className="text-muted">בהגדרות</span></li>
          </ul>
        </details>
      </div>
    </DemoShell>
  );
}
