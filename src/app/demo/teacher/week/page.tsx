"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, Empty, btn, input } from "@/components/ui";
import { BELLS } from "@/app/demo/_lib/school";
import { DemoLoading, DemoShell, teacherNav, useDemoTeacher } from "@/app/demo/_lib/ui";
import { requestTimetableChange } from "../_actions";
import { myWeek } from "../_data";

const DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי"];
const TIMES = new Map(BELLS.map((b) => [b.period, `${b.starts}–${b.ends}`]));

export default function DemoTeacherWeek() {
  const s = useDemoTeacher();
  const sp = useSearchParams();
  const router = useRouter();
  if (!s) return <DemoLoading nav={teacherNav} wide />;
  const { db, user } = s;
  const lessons = myWeek(db, user.teacherId);
  const reqErr = sp.get("reqErr");

  return (
    <DemoShell nav={teacherNav} who={user.name} wide>
      <div className="flex flex-col gap-5">
        <div>
          <h1 className="text-2xl font-bold">המערכת השבועית שלי</h1>
          <p className="text-muted">המערכת הקבועה. שינויים חד-פעמיים מופיעים בדף הבית. לשינוי קבוע שולחים בקשה להנהלה, והיא מאשרת ומעדכנת.</p>
        </div>
        {sp.get("requested") && <p role="status" className="rounded-xl bg-success-soft p-3 text-success">הבקשה נשלחה להנהלה. תקבלו עדכון כשהיא תטופל.</p>}
        {reqErr && <p role="alert" className="rounded-xl bg-danger-soft p-3 text-danger">{reqErr}</p>}
        <details className="rounded-xl border border-line bg-card">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold text-primary">בקשת שינוי קבוע במערכת</summary>
          <form onSubmit={(e) => { e.preventDefault(); router.push(requestTimetableChange(new FormData(e.currentTarget))); }} className="grid gap-2 border-t border-line p-4 sm:grid-cols-[auto_auto_1fr_auto] sm:items-end">
            <label className="text-sm text-muted">יום
              <select name="day" className={input}>{DAYS.map((n, d) => <option key={d} value={d}>{n}</option>)}</select>
            </label>
            <label className="text-sm text-muted">שעה
              <select name="period" className={input}>{Array.from({ length: 10 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select>
            </label>
            <label className="text-sm text-muted">מה מבקשים לשנות?
              <input name="note" required maxLength={300} placeholder="למשל: להזיז את השיעור לשעה 5 או להעביר לחדר 12" className={input} />
            </label>
            <button className={btn}>שליחה להנהלה</button>
          </form>
        </details>
        {lessons.length === 0 ? <Empty>אין שיעורים קבועים במערכת.</Empty> : (
          <div className="grid gap-4 md:grid-cols-5">
            {[0, 1, 2, 3, 4].map((d) => {
              const dayLessons = lessons.filter((l) => l.day === d);
              return (
                <Card key={d} className="flex flex-col gap-2">
                  <h2 className="border-b border-line pb-2 font-bold">יום {DAYS[d]}</h2>
                  {dayLessons.length === 0 ? <p className="text-sm text-muted">יום חופשי</p> : dayLessons.map((l, i) => (
                    <div key={i} className="rounded-lg bg-bg p-2.5 text-sm">
                      <div className="flex justify-between text-xs text-muted"><span>שעה {l.period}</span><span>{TIMES.get(l.period)}</span></div>
                      <p className="font-semibold">{l.subject}</p>
                      <p className="text-xs text-muted">{l.classes}{l.room ? ` · ${l.room}` : ""}</p>
                    </div>
                  ))}
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </DemoShell>
  );
}
