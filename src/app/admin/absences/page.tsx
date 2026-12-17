import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Badge, Card, DivisionBadge, Empty, Shell, Skeleton, btn, btnGhost, input } from "@/components/ui";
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

  const byAbsence = new Map<number, Row[]>();
  for (const a of affected) (byAbsence.get(a.absence_id as number) ?? byAbsence.set(a.absence_id as number, []).get(a.absence_id as number)!).push(a);
  const shown = absences.filter((a) => {
    const lessons = byAbsence.get(a.id as number) ?? [];
    if (division && !lessons.some((l) => l.division_id === division)) return false;
    if (onlyOpen && !lessons.some((l) => l.status === "regular" || l.status === "cancelled")) return false;
    return true;
  });
  const link = (extra: Record<string, string>) => `/admin/absences?${new URLSearchParams({ date, ...(division ? { division } : {}), ...extra }).toString()}`;
  const chip = (on: boolean) => `rounded-lg px-3 py-1.5 text-sm font-medium ${on ? "bg-primary text-white" : "border border-line hover:bg-bg"}`;

  return (
    <Shell nav={adminNav} who={user.name} switchTo={{ href: "/teacher", label: "המערכת האישית שלי" }} wide>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="text-3xl font-bold">היעדרויות</h1><p className="text-muted">{formatDate(date)}</p></div>
          <form action={recompute}><input type="hidden" name="date" value={date} /><button className={btn}>הפעלת האלגוריתם לכל השיעורים</button></form>
        </div>
        {typeof sp.msg === "string" && <p className="rounded-xl bg-success-soft p-3 font-medium text-success">{sp.msg}</p>}
        {typeof sp.err === "string" && <p role="alert" className="rounded-xl bg-danger-soft p-3 font-medium text-danger">{sp.err}</p>}

        <Card className="flex flex-wrap items-center gap-2">
          <Link href={`/admin/absences?when=today`} className={chip(when === "today")}>היום</Link>
          <Link href={`/admin/absences?date=${nextSchoolDay()}`} className={chip(!when && date === nextSchoolDay())}>מחר</Link>
          <Link href={link({ date: addDays(date, 1) })} className={chip(false)}>היום הבא ←</Link>
          <span className="mx-1 h-6 w-px bg-line" />
          {[["", "כל החטיבות"], ["middle", "חטיבת ביניים"], ["high", "חטיבה עליונה"]].map(([v, l]) => (
            <Link key={v} href={`/admin/absences?${new URLSearchParams({ date, ...(v ? { division: v } : {}), ...(onlyOpen ? { open: "1" } : {}) })}`} className={chip(division === v)}>{l}</Link>
          ))}
          <Link href={`/admin/absences?${new URLSearchParams({ date, ...(division ? { division } : {}), ...(onlyOpen ? {} : { open: "1" }) })}`} className={chip(onlyOpen)}>רק ללא פתרון</Link>
          <form className="ms-auto flex gap-2">
            <input type="hidden" name="date" value={date} />
            <input name="q" aria-label="חיפוש היעדרות לפי שם מורה" defaultValue={q} placeholder="חיפוש מורה" className={input + " max-w-40 py-1.5"} />
            <input type="date" name="date" defaultValue={date} className={input + " py-1.5"} aria-label="תאריך" />
            <button className={btnGhost + " py-1.5"}>הצגה</button>
          </form>
        </Card>

        {shown.length === 0 ? <Empty>אין היעדרויות שתואמות לסינון.</Empty> : (
          <div className="flex flex-col gap-3">
            {shown.map((a) => {
              const lessons = byAbsence.get(a.id as number) ?? [];
              const open = lessons.filter((l) => l.status === "regular" || l.status === "cancelled").length;
              return (
                <Card key={a.id as number}>
                  <details>
                    <summary className="flex cursor-pointer flex-wrap items-center gap-3">
                      <strong className="text-lg">{a.teacher as string}</strong>
                      <span className="text-muted">{a.period_from === 0 && a.period_to === 10 ? "כל היום" : `שעות ${a.period_from}–${a.period_to}`} · {REASON[a.reason as string]}</span>
                      {a.late === true && <Badge tone="warn">דיווח מאוחר</Badge>}
                      <span className="ms-auto flex gap-2"><Badge tone="neutral">{lessons.length} שיעורים מושפעים</Badge><Badge tone={open ? "danger" : "success"}>{open ? `${open} ללא פתרון` : "טופל"}</Badge></span>
                    </summary>
                    <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
                      {a.note ? <p className="text-sm text-muted">פירוט: {a.note as string}</p> : null}
                      {lessons.length === 0 ? <p className="text-sm text-muted">לא נמצאו שיעורים מושפעים בשעות האלה.</p> : lessons.map((l) => (
                        <div key={l.lesson_id as string} className="flex flex-wrap items-center gap-2 rounded-lg bg-bg p-2 text-sm">
                          <span className="grid size-7 place-items-center rounded-md bg-primary-soft font-bold text-primary">{l.period as number}</span>
                          <strong>{l.subject as string}</strong>
                          <span className="text-muted">{(Array.isArray(l.classes) ? (l.classes as string[]) : []).slice(0, 3).join(", ")}</span>
                          <DivisionBadge id={l.division_id as "middle" | "high"} />
                          <Badge tone={l.status === "cancelled" ? "danger" : l.status === "regular" ? "warn" : "success"}>{STATUS[l.status as string]}</Badge>
                          <Link className={btnGhost + " ms-auto px-3 py-1 text-sm"}
                            href={`/admin/schedules?view=class&id=${l.class_id}&date=${date}&edit=${l.lesson_id}&sub=1`}>שיבוץ מחליף / טיפול</Link>
                        </div>
                      ))}
                      <form action={cancelAbsenceAdmin} className="mt-1"><input type="hidden" name="id" value={a.id as number} /><button className={btnGhost + " text-sm text-danger"}>ביטול ההיעדרות</button></form>
                    </div>
                  </details>
                </Card>
              );
            })}
          </div>
        )}

        <Card>
          <h2 className="mb-3 text-lg font-bold">דיווח היעדרות עבור מורה</h2>
          <form action={adminReportAbsence} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm text-muted">מורה
              <select name="teacherId" className={input} required>{teachers.map((t) => <option key={t.id as string} value={t.id as string}>{t.full_name as string}</option>)}</select>
            </label>
            <label className="text-sm text-muted">תאריך<input type="date" name="date" defaultValue={date} className={input} required /></label>
            <label className="text-sm text-muted">סיבה
              <select name="reason" className={input}><option value="sick">מחלה</option><option value="child_sick">מחלת ילד</option><option value="reserve">מילואים</option><option value="other">אחר</option></select>
            </label>
            <div className="flex items-end gap-3 text-sm">
              <label className="flex items-center gap-1"><input type="radio" name="hours" value="all" defaultChecked /> כל היום</label>
              <label className="flex items-center gap-1"><input type="radio" name="hours" value="range" /> שעות</label>
              <select name="from" aria-label="משעה" className={input + " w-16 px-2"} defaultValue={1}>{Array.from({ length: 11 }, (_, i) => <option key={i}>{i}</option>)}</select>–
              <select name="to" aria-label="עד שעה" className={input + " w-16 px-2"} defaultValue={10}>{Array.from({ length: 11 }, (_, i) => <option key={i}>{i}</option>)}</select>
            </div>
            <button className={btn + " w-fit"}>רישום היעדרות</button>
          </form>
        </Card>
      </div>
    </Shell>
  );
}
