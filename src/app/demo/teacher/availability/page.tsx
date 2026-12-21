"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, Notice, btn } from "@/components/ui";
import { DemoLoading, DemoShell, teacherNav, useDemoTeacher } from "@/app/demo/_lib/ui";
import { saveAvailability } from "../_actions";

const DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי"];
const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8];

export default function DemoAvailabilityPage() {
  const s = useDemoTeacher();
  const sp = useSearchParams();
  const router = useRouter();
  if (!s) return <DemoLoading nav={teacherNav} />;
  const { db, user } = s;
  const taught = new Set(db.lessons.filter((l) => l.teacherId === user.teacherId && l.isActive).map((l) => `${l.day}-${l.period}`));
  const unavail = new Set(db.unavailability.filter((u) => u.teacherId === user.teacherId).map((u) => `${u.day}-${u.period}`));

  return (
    <DemoShell nav={teacherNav} who={user.name}>
      <div className="flex flex-col gap-5">
        <div>
          <h1 className="text-2xl font-bold">זמינות למילוי מקום</h1>
          <p className="text-muted">סמנו את השעות שבהן <strong>אי אפשר</strong> לשבץ אתכם למילוי מקום. שעות שבהן אתם כבר מלמדים מסומנות אוטומטית.</p>
        </div>
        {sp.get("saved") && <Notice tone="success">הזמינות נשמרה.</Notice>}
        <Card>
          <form onSubmit={(e) => { e.preventDefault(); router.push(saveAvailability(new FormData(e.currentTarget))); }} className="flex flex-col gap-4">
            <div className="overflow-x-auto">
              <table className="w-full text-center text-sm">
                <thead>
                  <tr className="border-b border-line text-muted">
                    <th className="py-2 text-start">שעה</th>
                    {DAYS.map((d) => <th key={d} className="py-2">יום {d}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {PERIODS.map((p) => (
                    <tr key={p}>
                      <td className="py-2 text-start font-semibold">שעה {p}</td>
                      {DAYS.map((_, d) => {
                        const k = `${d}-${p}`;
                        if (taught.has(k)) return <td key={d} className="py-2 text-xs text-muted">מלמד/ת</td>;
                        return (
                          <td key={d} className="py-2">
                            <input type="checkbox" name="u" value={k} defaultChecked={unavail.has(k)} aria-label={`יום ${DAYS[d]} שעה ${p}`} className="size-4 accent-[var(--color-primary)]" />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button className={btn + " w-fit"}>שמירת זמינות</button>
          </form>
        </Card>
      </div>
    </DemoShell>
  );
}
