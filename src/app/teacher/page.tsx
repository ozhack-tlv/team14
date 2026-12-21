import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Badge, Card, Empty, Shell, Skeleton, btn, btnGhost, input } from "@/components/ui";
import { requireTeacher } from "@/lib/auth";
import { sql } from "@/lib/db";
import { currentOrNextSchoolDay, dayIndex, formatDate, nextSchoolDay, schoolYear, todayIL } from "@/lib/dates";
import { teacherNav } from "@/lib/nav";
import { DECLINE_REASONS } from "@/lib/substitution";
import { AutoRefresh } from "@/components/AutoRefresh";
import { AlertsBar } from "@/components/AlertsBar";
import { cancelAbsence, declineSubstitution, returnFromReserve } from "./actions";

export default function TeacherHome({ searchParams }: PageProps<"/teacher">) {
  return (
    <Suspense fallback={<Shell nav={teacherNav}><Skeleton /></Shell>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const REASON: Record<string, string> = { sick: "מחלה", child_sick: "מחלת ילד", reserve: "מילואים", other: "אחר", vacation: "יום בחירה" };
type Row = Record<string, unknown>;

async function Content({ searchParams }: { searchParams: PageProps<"/teacher">["searchParams"] }) {
  await connection();
  const user = await requireTeacher();
  const sp = await searchParams;
  const uid = user.teacherId;
  const date = currentOrNextSchoolDay();
  const subs = (await sql`
    select v.date::text as date, v.status as vstatus, dl.lesson_id, dl.period, s.name as subject, ot.full_name as original_teacher,
           (select string_agg(distinct c.name, ', ') from lesson_classes lc join classes c on c.id = lc.class_id where lc.lesson_id = l.id) as classes,
           r.name as room,
           exists (select 1 from substitution_declines x where x.teacher_id = ${uid} and x.lesson_id = dl.lesson_id and x.date = v.date and x.status = 'open') as declined
    from daily_lessons dl
    join schedule_versions v on v.id = dl.version_id and v.date >= ${todayIL()}::date
      and v.id = (select x.id from schedule_versions x where x.date = v.date and x.status in ('published','draft') order by (x.status = 'published') desc, x.id desc limit 1)
    join lessons l on l.id = dl.lesson_id join subjects s on s.id = l.subject_id
    left join teachers ot on ot.id = l.teacher_id left join rooms r on r.id = coalesce(dl.room_id, l.room_id)
    where dl.teacher_id = ${uid} and dl.status = 'substitute' and dl.period is not null
    order by v.date, dl.period`) as Row[];
  const y = schoolYear();
  const [divisions, lessons, absences, unread, balance] = await Promise.all([
    sql`select division_id from teacher_divisions where teacher_id = ${uid}`,
    sql`
      select coalesce(d.period, l.period) as period, coalesce(d.status, 'regular') as status, s.name as subject,
             string_agg(distinct c.name, ', ' order by c.name) as classes, r.name as room,
             (d.teacher_id = ${uid} and l.teacher_id <> ${uid}) as is_substitute
      from lessons l join subjects s on s.id = l.subject_id
      join lesson_classes lc on lc.lesson_id = l.id join classes c on c.id = lc.class_id
      left join rooms r on r.id = l.room_id
      left join (select dl.* from daily_lessons dl join schedule_versions v on v.id = dl.version_id
                 where v.date = ${date} and v.status = 'published') d on d.lesson_id = l.id
      where (case when d.lesson_id is not null then d.teacher_id = ${uid} or (l.teacher_id = ${uid} and d.status = 'cancelled')
                  else l.teacher_id = ${uid} end)
        and l.day = ${dayIndex(date)} and l.is_active
      group by l.id, d.period, d.status, d.teacher_id, l.period, l.teacher_id, s.name, r.name order by 1`,
    sql`select id, to_char(date, 'YYYY-MM-DD') as date, period_from, period_to, reason from absences
        where teacher_id = ${uid} and status = 'active' and date >= ${todayIL()} order by date`,
    sql`select count(*)::int as n from notifications where teacher_id = ${uid} and read_at is null`,
    // Same counting as the admin's teachers page: sick-day absences and choice days in this school year.
    sql`select t.sick_days_allowed::float as allowed,
               (select count(*)::int from absences a where a.teacher_id = t.id and a.reason = 'sick' and a.status = 'active' and a.date between ${y.from}::date and ${y.to}::date) as sick_used,
               (select count(*)::int from vacation_requests v where v.teacher_id = t.id and v.status in ('pending','approved') and v.date between ${y.from}::date and ${y.to}::date) as vac_used
        from teachers t where t.id = ${uid}`,
  ]);
  const bal = (balance as Row[])[0] ?? { allowed: 0, sick_used: 0, vac_used: 0 };
  const sickLeft = (bal.allowed as number) - (bal.sick_used as number);
  const divs = (divisions as Row[]).map((d) => d.division_id as string);

  return (
    <Shell nav={teacherNav} who={user.name} switchTo={user.isAdmin ? { href: "/admin", label: "ניהול בית הספר" } : undefined}>
      <AutoRefresh seconds={60} />
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">שלום, {user.name}</h1>
            <p className="mt-1 text-muted">
              {formatDate(date)}
              {divs.map((d) => <span key={d} className="ms-2"><Badge tone={d === "middle" ? "warn" : "primary"}>{d === "middle" ? "חטיבת ביניים" : "חטיבה עליונה"}</Badge></span>)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/teacher/tasks" className={btnGhost + " px-5 py-3.5 text-lg"}>הוספת מבחן או מטלה</Link>
            <Link href="/teacher/absence" className={btn + " px-8 py-3.5 text-lg"}>דיווח על היעדרות</Link>
          </div>
        </div>
        <AlertsBar kind={user.isAdmin ? "admin" : "teacher"} />

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line">
          <div className="bg-card px-4 py-3">
            <dt className="text-sm text-muted">ימי מחלה שנותרו השנה</dt>
            {(bal.allowed as number) > 0 ? (
              <dd><span className={`tnum text-2xl font-bold ${sickLeft < 0 ? "text-danger" : sickLeft <= 2 ? "text-warn" : ""}`}>{sickLeft}</span>
                <span className="text-sm text-muted"> מתוך {bal.allowed as number} (נוצלו {bal.sick_used as number})</span></dd>
            ) : <dd className="text-sm text-muted">המנהלת עוד לא הזינה את המכסה. נוצלו {bal.sick_used as number}.</dd>}
          </div>
          <div className="bg-card px-4 py-3">
            <dt className="text-sm text-muted">ימי בחירה שנותרו</dt>
            <dd><span className="tnum text-2xl font-bold">{Math.max(0, 2 - (bal.vac_used as number))}</span><span className="text-sm text-muted"> מתוך 2</span></dd>
          </div>
        </dl>

        {sp.denied && <p className="rounded-xl bg-danger-soft p-4 font-medium text-danger">אין לך הרשאה לאזור ההנהלה.</p>}
        {sp.reported === "1" && <p className="rounded-xl bg-success-soft p-4 font-medium text-success">הדיווח התקבל בהצלחה. מערכת השעות תתעדכן באופן אוטומטי.</p>}
        {sp.reported === "late" && <p className="rounded-xl bg-warn-soft p-4 font-medium text-warn">הדיווח התקבל כדיווח מאוחר (אחרי 20:00). ההנהלה תטפל בו בעדכון ממוקד.</p>}
        {sp.returned === "1" && <p role="status" className="rounded-xl bg-success-soft p-4 font-medium text-success">החזרה עודכנה. ימי המילואים שאחריה בוטלו.</p>}
        {sp.declined === "1" && <p className="rounded-xl bg-success-soft p-4 font-medium text-success">ההנהלה קיבלה את ההסבר שלך ותמצא מחליף אחר.</p>}
        {typeof sp.declineErr === "string" && <p role="alert" className="rounded-xl bg-danger-soft p-4 font-medium text-danger">{sp.declineErr}</p>}
        {subs.length > 0 && (
          <section aria-labelledby="subs" className="rounded-xl border-2 border-warn/40 bg-warn-soft p-4">
            <h2 id="subs" className="text-lg font-bold text-warn">שובצת למילוי מקום ({subs.length})</h2>
            <p className="text-sm text-warn/90">השיעורים האלה נוספו למערכת שלך. אם אי אפשר, לחצו על &quot;יש לי בעיה&quot; והסבירו למה.</p>
            <ul className="mt-3 flex flex-col gap-2">
              {subs.map((x) => (
                <li key={`${x.date}${x.lesson_id}`} className="rounded-xl bg-card p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p>
                      <strong>{formatDate(x.date as string)}, שעה {x.period as number}</strong> · {x.subject as string} · {x.classes as string}
                      {x.room ? <span className="text-muted"> · {x.room as string}</span> : null}
                      <span className="block text-sm text-muted">במקום {x.original_teacher as string}{x.vstatus === "draft" ? " · טרם פורסם סופית" : ""}</span>
                    </p>
                    {x.declined ? <Badge tone="warn">הבקשה שלך אצל ההנהלה</Badge> : null}
                  </div>
                  {!x.declined && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-sm font-semibold text-primary">יש לי בעיה</summary>
                      <form action={declineSubstitution} className="mt-2 flex flex-col gap-2">
                        <input type="hidden" name="lessonId" value={x.lesson_id as string} />
                        <input type="hidden" name="date" value={x.date as string} />
                        <label className="text-sm text-muted">מה הסיבה?
                          <select name="reason" className={input}>{DECLINE_REASONS.map((r) => <option key={r}>{r}</option>)}</select>
                        </label>
                        <label className="text-sm text-muted">הסבר קצר (חובה)
                          <textarea name="note" required minLength={3} maxLength={400} rows={2} className={input} />
                        </label>
                        <button className={btn + " w-fit"}>שליחה להנהלה</button>
                      </form>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        {(unread[0].n as number) > 0 && (
          <Link href="/teacher/notifications" className="rounded-xl bg-primary-soft p-4 font-medium text-primary">יש לך {unread[0].n as number} עדכונים חדשים</Link>
        )}

        <Card>
          <h2 className="mb-3 text-lg font-bold">המערכת שלי</h2>
          {lessons.length === 0 ? <Empty>אין לך שיעורים ביום הזה.</Empty> : (
            <ul className="divide-y divide-line">
              {(lessons as Row[]).map((l, i) => (
                <li key={i} className="flex items-center gap-4 py-3">
                  <span className="grid size-9 place-items-center rounded-lg bg-primary-soft font-bold text-primary">{l.period as number}</span>
                  <span className="flex-1 font-medium">
                    {l.subject as string} · {l.classes as string}
                    {l.status === "cancelled" && <> <Badge tone="dangerSolid"><span aria-hidden>✕</span>מבוטל</Badge></>}
                    {l.status === "moved" && <> <Badge tone="primary">הועבר</Badge></>}
                    {l.is_substitute === true && <> <Badge tone="warn">מילוי מקום</Badge></>}
                  </span>
                  <span className="hidden text-sm text-muted sm:inline">{l.room as string}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-bold">ההיעדרויות שדיווחתי</h2>
          {absences.length === 0 ? <Empty>אין היעדרויות פעילות.</Empty> : (
            <ul className="divide-y divide-line">
              {(absences as Row[]).map((a) => (
                <li key={a.id as number} className="flex items-center gap-3 py-3">
                  <span className="flex-1">
                    <strong>{formatDate(a.date as string)}</strong>
                    <span className="text-muted"> · {a.period_from === 0 && a.period_to === 10 ? "כל היום" : `שעות ${a.period_from}–${a.period_to}`} · {REASON[a.reason as string]}</span>
                  </span>
                  <form action={cancelAbsence}>
                    <input type="hidden" name="id" value={a.id as number} />
                    <button className={btnGhost}>ביטול דיווח</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          {(absences as Row[]).some((a) => a.reason === "reserve") && (
            <form action={returnFromReserve} className="mt-3 flex flex-wrap items-end gap-2 rounded-xl bg-primary-soft p-3">
              <label className="text-sm">חזרתי ממילואים. אני מלמד/ת שוב מתאריך
                <input type="date" name="from" defaultValue={nextSchoolDay()} min={todayIL()} className={input + " !min-h-10"} />
              </label>
              <button className={btn + " !min-h-10 px-4 py-1"}>עדכון חזרה</button>
            </form>
          )}
          <p className="mt-3 text-sm text-muted">דיווח עד 20:00 נכנס לחישוב הרגיל. אחרי השעה הזו הוא מסומן כדיווח מאוחר. היום הלימודים הבא: {formatDate(nextSchoolDay())}.</p>
        </Card>
      </div>
    </Shell>
  );
}
