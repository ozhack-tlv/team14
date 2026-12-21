"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Badge, Card, Empty, Notice, btn, btnGhostSm, input } from "@/components/ui";
import { formatDate, nextSchoolDay, todayIL } from "@/lib/dates";
import { DemoLoading, DemoShell, teacherNav, useDemoTeacher } from "@/app/demo/_lib/ui";
import { cancelVacation, requestVacation } from "../_actions";
import { balance } from "../_data";

const ERR: Record<string, string> = {
  date: "תאריך לא תקין.",
  past: "אי אפשר לבקש יום בחירה לתאריך שכבר עבר.",
  noschool: "ביום הזה אין לימודים.",
  limit: "נוצלו כבר שני ימי הבחירה לשנת הלימודים.",
};
const STATUS: Record<string, [string, "warn" | "success" | "danger" | "neutral"]> = {
  pending: ["ממתין לאישור", "warn"],
  approved: ["אושר", "success"],
  rejected: ["נדחה", "danger"],
  cancelled: ["בוטל", "neutral"],
};

export default function DemoVacationPage() {
  const s = useDemoTeacher();
  const sp = useSearchParams();
  const router = useRouter();
  if (!s) return <DemoLoading nav={teacherNav} />;
  const { db, user } = s;
  const bal = balance(db, user.teacherId);
  const left = Math.max(0, 2 - bal.vacUsed);
  const list = db.vacations.filter((v) => v.teacherId === user.teacherId).sort((a, b) => b.date.localeCompare(a.date));
  const errKey = sp.get("err");

  return (
    <DemoShell nav={teacherNav} who={user.name}>
      <div className="flex flex-col gap-5">
        <div>
          <h1 className="text-2xl font-bold">ימי בחירה</h1>
          <p className="text-muted">לכל מורה יש שני ימי בחירה בשנת לימודים, באישור ההנהלה. נותרו לך <strong className="text-fg">{left} מתוך 2</strong>.</p>
        </div>
        {sp.get("ok") && <Notice tone="success">הבקשה נשלחה לאישור ההנהלה.</Notice>}
        {errKey && ERR[errKey] && <Notice tone="danger">{ERR[errKey]}</Notice>}
        <Card>
          <form onSubmit={(e) => { e.preventDefault(); router.push(requestVacation(new FormData(e.currentTarget))); }} className="flex flex-wrap items-end gap-3">
            <label className="text-sm text-muted">תאריך מבוקש
              <input type="date" name="date" required min={todayIL()} defaultValue={nextSchoolDay()} className={input + " mt-1"} />
            </label>
            <button disabled={left <= 0} className={btn}>שליחת בקשה</button>
          </form>
        </Card>
        {list.length === 0 ? <Empty>אין בקשות לימי בחירה.</Empty> : (
          <div className="flex flex-col gap-2">
            {list.map((v) => {
              const [label, tone] = STATUS[v.status] ?? STATUS.pending;
              return (
                <Card key={v.id} className="flex items-center justify-between gap-3">
                  <span className="font-semibold">{formatDate(v.date)}</span>
                  <div className="flex items-center gap-2">
                    <Badge tone={tone}>{label}</Badge>
                    {v.status === "pending" && <button type="button" onClick={() => cancelVacation(v.id)} className={btnGhostSm}>ביטול</button>}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </DemoShell>
  );
}
