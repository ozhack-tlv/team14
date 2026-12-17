import { connection } from "next/server";
import { Suspense } from "react";
import { Card, Empty, Shell, Skeleton } from "@/components/ui";
import { requireTeacher } from "@/lib/auth";
import { sql } from "@/lib/db";
import { teacherNav } from "@/lib/nav";

export default function Page() {
  return (
    <Suspense fallback={<Shell nav={teacherNav}><Skeleton /></Shell>}>
      <Content />
    </Suspense>
  );
}

const DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי"];
type Row = Record<string, unknown>;

async function Content() {
  await connection();
  const user = await requireTeacher();
  const lessons = (await sql`
    select l.day, l.period, s.name as subject, string_agg(distinct c.name, ', ' order by c.name) as classes, r.name as room
    from lessons l join subjects s on s.id = l.subject_id join lesson_classes lc on lc.lesson_id = l.id
    join classes c on c.id = lc.class_id left join rooms r on r.id = l.room_id
    where l.teacher_id = ${user.teacherId} and l.is_active group by l.id, s.name, r.name order by l.day, l.period`) as Row[];
  const bells = (await sql`select period, starts, ends from bell_times`) as Row[];
  const time = new Map(bells.map((b) => [b.period as number, `${b.starts}–${b.ends}`]));
  return (
    <Shell nav={teacherNav} who={user.name} switchTo={user.isAdmin ? { href: "/admin", label: "מעבר לניהול בית הספר" } : undefined} wide>
      <div className="flex flex-col gap-5">
        <div>
          <h1 className="text-3xl font-bold">המערכת השבועית שלי</h1>
          <p className="text-muted">זו המערכת הקבועה. שינוי קבוע בה נעשה דרך הנהלת בית הספר, ושינויים חד-פעמיים מופיעים בדף הבית.</p>
        </div>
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
