import { connection } from "next/server";
import { Suspense } from "react";
import { Badge, Card, Empty, Shell, Skeleton, btn, btnGhost, input } from "@/components/ui";
import { requireTeacher } from "@/lib/auth";
import { sql } from "@/lib/db";
import { addDays, formatDate, schoolYear, todayIL } from "@/lib/dates";
import { teacherNav } from "@/lib/nav";
import { cancelVacation, requestVacation } from "../actions";

export default function Page({ searchParams }: PageProps<"/teacher/vacation">) {
  return (
    <Suspense fallback={<Shell nav={teacherNav}><Skeleton /></Shell>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const STATUS: Record<string, [string, "warn" | "success" | "danger"]> = {
  pending: ["ממתין לאישור", "warn"], approved: ["אושר", "success"], rejected: ["נדחה", "danger"],
};

async function Content({ searchParams }: { searchParams: PageProps<"/teacher/vacation">["searchParams"] }) {
  await connection();
  const user = await requireTeacher();
  const sp = await searchParams;
  const y = schoolYear();
  const rows = (await sql`select id, date::text as date, status from vacation_requests
    where teacher_id = ${user.teacherId} and status <> 'cancelled' and date between ${y.from}::date and ${y.to}::date order by date`) as { id: number; date: string; status: string }[];
  const used = rows.filter((r) => r.status !== "rejected").length;
  const earliest = addDays(todayIL(), 7);
  return (
    <Shell nav={teacherNav} who={user.name} switchTo={user.isAdmin ? { href: "/admin", label: "מעבר לניהול בית הספר" } : undefined}>
      <div className="mx-auto flex max-w-xl flex-col gap-5">
        <div>
          <h1 className="text-3xl font-bold">ימי בחירה</h1>
          <p className="text-muted">לכל מורה יש שני ימי בחירה בשנה. צריך לבקש לפחות שבוע מראש, והבקשה מאושרת על ידי ההנהלה.</p>
        </div>
        {typeof sp.msg === "string" && <p className="rounded-xl bg-success-soft p-3 font-medium text-success">{sp.msg}</p>}
        {typeof sp.err === "string" && <p role="alert" className="rounded-xl bg-danger-soft p-3 font-medium text-danger">{sp.err}</p>}
        <Card className="flex flex-col gap-3">
          <p className="text-lg font-bold">נוצלו {used} מתוך 2</p>
          {used < 2 ? (
            <form action={requestVacation} className="flex flex-wrap items-end gap-3">
              <label className="text-sm text-muted">תאריך (מ-{formatDate(earliest)})
                <input type="date" name="date" min={earliest} required className={input} />
              </label>
              <button className={btn}>שליחת בקשה</button>
            </form>
          ) : <p className="text-muted">ניצלתם את שני ימי הבחירה של השנה.</p>}
        </Card>
        <Card className="flex flex-col gap-2">
          <h2 className="font-bold">הבקשות שלי</h2>
          {rows.length === 0 ? <Empty>עוד לא ביקשתם יום בחירה.</Empty> : (
            <ul className="divide-y divide-line">
              {rows.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="font-medium">{formatDate(r.date)}</span>
                  <span className="flex items-center gap-2">
                    <Badge tone={STATUS[r.status][1]}>{STATUS[r.status][0]}</Badge>
                    {r.status !== "rejected" && r.date > todayIL() && (
                      <form action={cancelVacation}><input type="hidden" name="id" value={r.id} /><button className={btnGhost + " px-3 py-1 text-xs"}>ביטול</button></form>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </Shell>
  );
}
