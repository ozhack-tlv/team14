import { connection } from "next/server";
import { Suspense } from "react";
import { Card, Shell, Skeleton, btn } from "@/components/ui";
import { requireTeacher } from "@/lib/auth";
import { sql } from "@/lib/db";
import { teacherNav } from "@/lib/nav";
import { saveAvailability } from "../actions";

export default function Page({ searchParams }: PageProps<"/teacher/availability">) {
  return (
    <Suspense fallback={<Shell nav={teacherNav}><Skeleton /></Shell>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const DAYS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳"];
const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

async function Content({ searchParams }: { searchParams: PageProps<"/teacher/availability">["searchParams"] }) {
  await connection();
  const user = await requireTeacher();
  const sp = await searchParams;
  const [blocked, teaching] = await Promise.all([
    sql`select day, period from teacher_unavailability where teacher_id = ${user.teacherId}`,
    sql`select day, period from lessons where teacher_id = ${user.teacherId} and is_active`,
  ]);
  const b = new Set((blocked as { day: number; period: number }[]).map((x) => `${x.day}:${x.period}`));
  const t = new Set((teaching as { day: number; period: number }[]).map((x) => `${x.day}:${x.period}`));
  return (
    <Shell nav={teacherNav} who={user.name} switchTo={user.isAdmin ? { href: "/admin", label: "ניהול בית הספר" } : undefined}>
      <form action={saveAvailability} className="flex flex-col gap-5">
        <div>
          <h1 className="text-2xl font-bold">זמינות</h1>
          <p className="text-muted">סמנו שעות שבהן <strong>לא ניתן</strong> לשבץ אתכם (למשל מילוי מקום או שיעור שהוזז). שעה בלי שיעור אינה נחשבת פנויה אוטומטית. שעות שבהן אתם מלמדים מסומנות בסגול.</p>
        </div>
        {sp.saved && <p className="rounded-xl bg-success-soft p-3 font-medium text-success">הזמינות נשמרה.</p>}
        <Card className="relative overflow-x-auto">
          <table className="w-full min-w-[420px] text-center">
            <thead><tr><th className="p-2 text-start text-sm text-muted">שעה</th>{DAYS.map((d) => <th key={d} className="p-2 text-sm text-muted">{d}</th>)}</tr></thead>
            <tbody>
              {PERIODS.map((p) => (
                <tr key={p} className="border-t border-line">
                  <td className="p-2 text-start font-bold">{p}</td>
                  {DAYS.map((_, d) => (
                    <td key={d} className="p-1">
                      {t.has(`${d}:${p}`)
                        ? <span className="inline-block rounded-lg bg-primary-soft px-3 py-2 text-xs font-semibold text-primary">מלמד/ת</span>
                        : <label className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-line px-3 py-2 has-[:checked]:border-danger has-[:checked]:bg-danger-soft">
                            <input type="checkbox" name="blocked" value={`${d}:${p}`} defaultChecked={b.has(`${d}:${p}`)} className="size-4" aria-label={`לא זמין יום ${DAYS[d]} שעה ${p}`} />
                          </label>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <button className={btn + " w-fit"}>שמירת זמינות</button>
      </form>
    </Shell>
  );
}
