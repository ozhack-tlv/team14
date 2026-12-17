import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Badge, Card, DivisionBadge, Empty, Notice, Shell, Skeleton, btn, btnDangerSm, btnGhostSm, input } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { addDays, dayIndex, formatDate, isSchoolDay, nextSchoolDay, todayIL } from "@/lib/dates";
import { adminNav } from "@/lib/nav";
import { adminReportAbsence, cancelAbsenceAdmin } from "../people-actions";
import { recompute } from "../actions";

export default function AbsencesPage({ searchParams }: PageProps<"/admin/absences">) {
  return (
    <Suspense fallback={<Shell nav={adminNav} wide><Skeleton /></Shell>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

type Row = Record<string, unknown>;
const REASON: Record<string, string> = { sick: "מחלה", child_sick: "מחלת ילד", reserve: "מילואים", other: "אחר", vacation: "יום בחירה" };
const STATUS: Record<string, string> = { regular: "ממתין לטיפול", moved: "הועבר", cancelled: "בוטל", substitute: "מילוי מקום" };
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

async function Content({ searchParams }: { searchParams: PageProps<"/admin/absences">["searchParams"] }) {
  await connection();
  const user = await requireAdmin();
  const sp = await searchParams;
  const when = str(sp.when);
  const dateRaw = str(sp.date);
  const date = when === "today" ? (isSchoolDay(todayIL()) ? todayIL() : nextSchoolDay())
    : /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) && isSchoolDay(dateRaw) ? dateRaw : nextSchoolDay();
  const division = str(sp.division) === "middle" || str(sp.division) === "high" ? str(sp.division) : "";
  const q = str(sp.q).trim();
  const onlyOpen = sp.open === "1";

  const absences = (await sql`
    select a.id, a.teacher_id, a.period_from, a.period_to, a.reason, a.note, a.created_at, t.full_name as teacher,
           ((a.created_at at time zone 'Asia/Jerusalem') > ((a.date - 1)::timestamp + interval '20 hours')) as late
    from absences a join teachers t on t.id = a.teacher_id
    where a.date = ${date} and a.status = 'active' and (${q} = '' or t.full_name ilike ${"%" + q + "%"}) order by t.full_name`) as Row[];
  const affected = (await sql`
    select a.id as absence_id, l.id as lesson_id, l.period, s.name as subject, g.division_id,
           array_agg(distinct c.name) as classes, (array_agg(c.id order by c.name))[1] as class_id,
           coalesce(d.status, 'regular') as status
    from absences a join lessons l on l.teacher_id = a.teacher_id and l.day = ${dayIndex(date)} and l.is_active and l.period between a.period_from and a.period_to
    join subjects s on s.id = l.subject_id join lesson_classes lc on lc.lesson_id = l.id join classes c on c.id = lc.class_id join grades g on g.id = c.grade_id
    left join daily_lessons d on d.lesson_id = l.id and d.version_id = (select id from schedule_versions where date = ${date} and status in ('published','draft') order by (status = 'published') desc, id desc limit 1)
    where a.date = ${date} and a.status = 'active'
    group by a.id, l.id, s.name, g.division_id, d.status order by l.period`) as Row[];
  const teachers = (await sql`select id, full_name from teachers where active order by full_name`) as Row[];
  const [workingVersion] = (await sql`select id from schedule_versions where date = ${date} and status in ('draft','published') limit 1`) as Row[];

  const byAbsence = new Map<number, Row[]>();
  for (const a of affected) (byAbsence.get(a.absence_id as number) ?? byAbsence.set(a.absence_id as number, []).get(a.absence_id as number)!).push(a);
  const shown = absences.filter((a) => {
    const lessons = byAbsence.get(a.id as number) ?? [];
    if (division && !lessons.some((l) => l.division_id === division)) return false;
    if (onlyOpen && !lessons.some((l) => l.status === "regular" || l.status === "cancelled")) return false;
    return true;
  });
  const link = (extra: Record<string, string>) => `/admin/absences?${new URLSearchParams({ date, ...(division ? { division } : {}), ...extra }).toString()}`;
  const chip = (on: boolean) => `rounded-full px-3 py-1 text-sm font-medium transition-colors ${on ? "bg-primary text-white" : "text-muted hover:bg-primary-soft hover:text-primary-strong"}`;

  return (
    <Shell nav={adminNav} who={user.name} switchTo={{ href: "/teacher", label: "המערכת האישית שלי" }} wide>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="text-2xl font-bold">היעדרויות</h1><p className="text-sm text-muted">{formatDate(date)}</p></div>
          {!workingVersion && absences.length > 0 && (
            <form action={recompute}><input type="hidden" name="date" value={date} /><button className={btn}>הצעת פתרונות לכל השיעורים</button></form>
          )}
        </div>
        {typeof sp.msg === "string" && <Notice tone="success">{sp.msg}</Notice>}
        {typeof sp.err === "string" && <Notice tone="danger">{sp.err}</Notice>}

        <Card className="flex flex-wrap items-center gap-1.5 !p-3">
          <Link href={`/admin/absences?when=today`} className={chip(when === "today")}>היום</Link>
          <Link href={`/admin/absences?date=${nextSchoolDay()}`} className={chip(!when && date === nextSchoolDay())}>מחר</Link>
          <Link href={link({ date: addDays(date, 1) })} className={chip(false)}>יום אחרי</Link>
          <span aria-hidden className="mx-1 h-5 w-px bg-line" />
          {[["", "כל החטיבות"], ["middle", "חטיבת ביניים"], ["high", "חטיבה עליונה"]].map(([v, l]) => (
            <Link key={v} href={`/admin/absences?${new URLSearchParams({ date, ...(v ? { division: v } : {}), ...(onlyOpen ? { open: "1" } : {}) })}`} className={chip(division === v)}>{l}</Link>
          ))}
          <Link href={`/admin/absences?${new URLSearchParams({ date, ...(division ? { division } : {}), ...(onlyOpen ? {} : { open: "1" }) })}`} className={chip(onlyOpen)}>רק ללא פתרון</Link>
          <form className="ms-auto flex gap-2">
            <input type="hidden" name="date" value={date} />
            <input name="q" type="search" aria-label="חיפוש היעדרות לפי שם מורה" defaultValue={q} placeholder="חיפוש מורה" className={input + " !min-h-9 max-w-40 !py-1 text-sm"} />
            <input type="date" name="date" defaultValue={date} className={input + " !min-h-9 !w-auto !py-1 text-sm"} aria-label="תאריך" />
            <button className={btnGhostSm}>הצגה</button>
          </form>
        </Card>

        {shown.length === 0 ? <Empty>אין היעדרויות שתואמות לסינון.</Empty> : (
          <div className="flex flex-col gap-3">
            {shown.map((a) => {
              const lessons = byAbsence.get(a.id as number) ?? [];
              const open = lessons.filter((l) => l.status === "regular" || l.status === "cancelled").length;
              return (
                <Card key={a.id as number} className="!p-0">
                  <details>
                    <summary className="disclose flex-wrap px-4 py-3">
                      <strong>{a.teacher as string}</strong>
                      <span className="text-sm text-muted">{a.period_from === 0 && a.period_to === 10 ? "כל היום" : `שעות ${a.period_from}–${a.period_to}`}, {REASON[a.reason as string]}</span>
                      {a.late === true && <Badge tone="warn">דיווח מאוחר</Badge>}
                      <span className="ms-auto flex gap-2"><Badge tone="neutral">{lessons.length} שיעורים מושפעים</Badge><Badge tone={open ? "danger" : "success"}>{open ? `${open} ללא פתרון` : "טופל"}</Badge></span>
                    </summary>
                    <div className="flex flex-col gap-2 border-t border-line p-3">
                      {a.note ? <p className="text-sm text-muted">פירוט: {a.note as string}</p> : null}
                      {lessons.length === 0 ? <p className="text-sm text-muted">לא נמצאו שיעורים מושפעים בשעות האלה.</p> : lessons.map((l) => (
                        <div key={l.lesson_id as string} className="flex flex-wrap items-center gap-2 rounded-lg bg-bg p-2 text-sm">
                          <span className="grid size-7 place-items-center rounded-md bg-primary-soft font-bold text-primary">{l.period as number}</span>
                          <strong>{l.subject as string}</strong>
                          <span className="text-muted">{(Array.isArray(l.classes) ? (l.classes as string[]) : []).slice(0, 3).join(", ")}</span>
                          <DivisionBadge id={l.division_id as "middle" | "high"} />
                          <Badge tone={l.status === "cancelled" ? "danger" : l.status === "regular" ? "warn" : "success"}>{STATUS[l.status as string]}</Badge>
                          <Link className={btnGhostSm + " ms-auto"}
                            href={`/admin/schedules?view=class&mode=day&id=${l.class_id}&date=${date}&edit=${l.lesson_id}`}>טיפול</Link>
                        </div>
                      ))}
                      <form action={cancelAbsenceAdmin} className="mt-1"><input type="hidden" name="id" value={a.id as number} /><button className={btnDangerSm}>ביטול ההיעדרות</button></form>
                    </div>
                  </details>
                </Card>
              );
            })}
          </div>
        )}

        <details className="rounded-xl border border-line bg-card">
          <summary className="disclose px-4 py-3 font-semibold">דיווח היעדרות עבור מורה</summary>
          <form action={adminReportAbsence} className="grid gap-3 border-t border-line p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex flex-col gap-1 text-sm text-muted">מורה
              <select name="teacherId" className={input} required>{teachers.map((t) => <option key={t.id as string} value={t.id as string}>{t.full_name as string}</option>)}</select>
            </label>
            <label className="flex flex-col gap-1 text-sm text-muted">תאריך<input type="date" name="date" defaultValue={date} className={input} required /></label>
            <label className="flex flex-col gap-1 text-sm text-muted">סיבה
              <select name="reason" className={input}><option value="sick">מחלה</option><option value="child_sick">מחלת ילד</option><option value="reserve">מילואים</option><option value="other">אחר</option></select>
            </label>
            <fieldset className="flex flex-col gap-1.5 text-sm">
              <legend className="mb-1 text-muted">שעות</legend>
              <div className="flex gap-3">
                <label className="flex items-center gap-1.5"><input type="radio" name="hours" value="all" defaultChecked className="size-4 accent-[var(--color-primary)]" /> כל היום</label>
                <label className="flex items-center gap-1.5"><input id="ah-range" type="radio" name="hours" value="range" className="size-4 accent-[var(--color-primary)]" /> חלק מהיום</label>
              </div>
              <div className="hidden items-center gap-1.5 [form:has(#ah-range:checked)_&]:flex">
                <select name="from" aria-label="משעה" className={input + " !min-h-9 !w-16 !px-2 !py-1"} defaultValue={1}>{Array.from({ length: 11 }, (_, i) => <option key={i}>{i}</option>)}</select>
                <span aria-hidden>עד</span>
                <select name="to" aria-label="עד שעה (כולל)" className={input + " !min-h-9 !w-16 !px-2 !py-1"} defaultValue={10}>{Array.from({ length: 11 }, (_, i) => <option key={i}>{i}</option>)}</select>
              </div>
            </fieldset>
            <button className={btn + " w-fit sm:col-span-2 lg:col-span-4"}>רישום היעדרות</button>
          </form>
        </details>
      </div>
    </Shell>
  );
}
