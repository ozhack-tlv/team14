import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Badge, Card, Empty, Shell, Skeleton, btn, btnGhost } from "@/components/ui";
import { requireTeacher } from "@/lib/auth";
import { sql } from "@/lib/db";
import { currentOrNextSchoolDay, dayIndex, formatDate, nextSchoolDay, todayIL } from "@/lib/dates";
import { teacherNav } from "@/lib/nav";
import { cancelAbsence } from "./actions";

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
  const [divisions, lessons, absences, unread] = await Promise.all([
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
  ]);
  const divs = (divisions as Row[]).map((d) => d.division_id as string);

  return (
    <Shell nav={teacherNav} who={user.name} switchTo={user.isAdmin ? { href: "/admin", label: "מעבר לניהול בית הספר" } : undefined}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">שלום, {user.name}</h1>
            <p className="mt-1 text-muted">
              {formatDate(date)}
              {divs.map((d) => <span key={d} className="ms-2"><Badge tone={d === "middle" ? "warn" : "primary"}>{d === "middle" ? "חטיבת ביניים" : "חטיבה עליונה"}</Badge></span>)}
            </p>
          </div>
          <Link href="/teacher/absence" className={btn + " px-8 py-3.5 text-lg"}>דיווח על היעדרות</Link>
        </div>

        {sp.denied && <p className="rounded-xl bg-danger-soft p-4 font-medium text-danger">אין לך הרשאה לאזור ההנהלה.</p>}
        {sp.reported === "1" && <p className="rounded-xl bg-success-soft p-4 font-medium text-success">הדיווח התקבל בהצלחה. מערכת השעות תתעדכן באופן אוטומטי.</p>}
        {sp.reported === "late" && <p className="rounded-xl bg-warn-soft p-4 font-medium text-warn">הדיווח התקבל כדיווח מאוחר (אחרי 20:00). ההנהלה תטפל בו בעדכון ממוקד.</p>}
        {(unread[0].n as number) > 0 && (
          <Link href="/teacher/notifications" className="rounded-xl bg-primary-soft p-4 font-medium text-primary">יש לך {unread[0].n as number} עדכונים חדשים ←</Link>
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
                    {l.status === "cancelled" && <> <Badge tone="danger">בוטל</Badge></>}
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
          <p className="mt-3 text-sm text-muted">דיווח עד 20:00 נכנס לחישוב הרגיל. אחרי השעה הזו הוא מסומן כדיווח מאוחר. היום הלימודים הבא: {formatDate(nextSchoolDay())}.</p>
        </Card>
      </div>
    </Shell>
  );
}
