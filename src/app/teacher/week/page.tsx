import { connection } from "next/server";
import { Suspense } from "react";
import { Card, Empty, Shell, Skeleton, btn, input } from "@/components/ui";
import { requestTimetableChange } from "../actions";
import { requireTeacher } from "@/lib/auth";
import { sql } from "@/lib/db";
import { teacherNav } from "@/lib/nav";

export default function Page({ searchParams }: PageProps<"/teacher/week">) {
  return (
    <Suspense fallback={<Shell nav={teacherNav}><Skeleton /></Shell>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי"];
type Row = Record<string, unknown>;

async function Content({ searchParams }: { searchParams: PageProps<"/teacher/week">["searchParams"] }) {
  await connection();
  const user = await requireTeacher();
  const sp = await searchParams;
  const lessons = (await sql`
    select l.day, l.period, s.name as subject, string_agg(distinct c.name, ', ' order by c.name) as classes, r.name as room
    from lessons l join subjects s on s.id = l.subject_id join lesson_classes lc on lc.lesson_id = l.id
    join classes c on c.id = lc.class_id left join rooms r on r.id = l.room_id
    where l.teacher_id = ${user.teacherId} and l.is_active group by l.id, s.name, r.name order by l.day, l.period`) as Row[];
  const bells = (await sql`select period, starts, ends from bell_times`) as Row[];
  const time = new Map(bells.map((b) => [b.period as number, `${b.starts}–${b.ends}`]));
  return (
    <Shell nav={teacherNav} who={user.name} switchTo={user.isAdmin ? { href: "/admin", label: "ניהול בית הספר" } : undefined} wide>
      <div className="flex flex-col gap-5">
        <div>
          <h1 className="text-3xl font-bold">המערכת השבועית שלי</h1>
          <p className="text-muted">המערכת הקבועה. שינויים חד-פעמיים מופיעים בדף הבית. לשינוי קבוע שולחים בקשה להנהלה, והיא מאשרת ומעדכנת.</p>
        </div>
        {sp.requested && <p role="status" className="rounded-xl bg-success-soft p-3 text-success">הבקשה נשלחה להנהלה. תקבלו עדכון כשהיא תטופל.</p>}
        {typeof sp.reqErr === "string" && <p role="alert" className="rounded-xl bg-danger-soft p-3 text-danger">{sp.reqErr}</p>}
        <details className="rounded-2xl border border-line bg-card">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold text-primary">בקשת שינוי קבוע במערכת</summary>
          <form action={requestTimetableChange} className="grid gap-2 border-t border-line p-4 sm:grid-cols-[auto_auto_1fr_auto] sm:items-end">
            <label className="text-sm text-muted">יום
              <select name="day" className={input}>{DAYS.map((n, d) => <option key={d} value={d}>{n}</option>)}</select>
            </label>
            <label className="text-sm text-muted">שעה
              <select name="period" className={input}>{Array.from({ length: 10 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select>
            </label>
            <label className="text-sm text-muted">מה צריך לשנות? (חובה)
              <input name="text" required minLength={5} maxLength={300} className={input} placeholder="למשל: להעביר את המתמטיקה של ח1 לשעה 3" />
            </label>
            <button className={btn}>שליחה להנהלה</button>
          </form>
        </details>
        {lessons.length === 0 ? <Empty>לא נמצאו שיעורים.</Empty> : (
          <div className="grid gap-4 md:grid-cols-3">
            {DAYS.map((name, d) => {
              const mine = lessons.filter((l) => l.day === d);
              if (!mine.length) return null;
              return (
                <Card key={d}>
                  <h2 className="mb-2 font-bold">יום {name}</h2>
                  <ul className="flex flex-col gap-2">
                    {mine.map((l, i) => (
                      <li key={i} className="flex gap-3 text-sm">
                        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary-soft font-bold text-primary">{l.period as number}</span>
                        <span>
                          <strong>{l.subject as string}</strong> · {l.classes as string}
                          <span dir="ltr" className="block text-start text-xs text-muted">{time.get(l.period as number)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </Shell>
  );
}
