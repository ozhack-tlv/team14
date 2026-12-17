import { connection } from "next/server";
import { Suspense } from "react";
import { Card, Shell, Skeleton, btn, btnGhost, input } from "@/components/ui";
import { todayIL } from "@/lib/dates";
import { requireTeacher } from "@/lib/auth";
import { reportAbsence } from "../actions";
import { teacherNav as nav } from "@/lib/nav";
import Link from "next/link";

const ERRORS: Record<string, string> = {
  date: "התאריך לא תקין או שכבר עבר.",
  hours: "טווח השעות לא תקין.",
  reason: "יש לבחור סיבת היעדרות.",
};

export default function AbsencePage({ searchParams }: PageProps<"/teacher/absence">) {
  return (
    <Suspense fallback={<Shell nav={nav}><Skeleton /></Shell>}>
      <Form searchParams={searchParams} />
    </Suspense>
  );
}

const hours = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const opt = "flex cursor-pointer items-center gap-2 rounded-xl border border-line px-4 py-3 has-[:checked]:border-primary has-[:checked]:bg-primary-soft";

async function Form({ searchParams }: { searchParams: PageProps<"/teacher/absence">["searchParams"] }) {
  await connection();
  const user = await requireTeacher();
  const sp = await searchParams;
  const err = typeof sp.error === "string" ? ERRORS[sp.error] : null;
  return (
    <Shell nav={nav} who={user.name} switchTo={user.isAdmin ? { href: "/admin", label: "מעבר לניהול בית הספר" } : undefined}>
      <form action={reportAbsence} className="mx-auto flex max-w-xl flex-col gap-6">
        <h1 className="text-3xl font-bold">דיווח על היעדרות</h1>
        {err && <p className="rounded-xl bg-danger-soft p-3 text-danger">{err}</p>}

        <Card className="flex flex-col gap-3">
          <h2 className="font-bold">1. מתי לא תוכל/י להגיע?</h2>
          <div className="grid grid-cols-3 gap-2">
            <label className={opt}><input type="radio" name="when" value="today" /> היום</label>
            <label className={opt}><input type="radio" name="when" value="tomorrow" defaultChecked /> מחר</label>
            <label className={opt}><input type="radio" name="when" value="date" /> תאריך</label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm text-muted">אם בחרת תאריך
              <input type="date" name="date" min={todayIL()} className={input} />
            </label>
            <label className="text-sm text-muted">מספר ימים
              <input type="number" name="days" min={1} max={30} defaultValue={1} className={input} />
            </label>
          </div>
        </Card>

        <Card className="flex flex-col gap-3">
          <h2 className="font-bold">2. באילו שעות?</h2>
          <div className="grid grid-cols-2 gap-2">
            <label className={opt}><input type="radio" name="hours" value="all" defaultChecked /> כל היום</label>
            <label className={opt}><input type="radio" name="hours" value="range" /> טווח שעות</label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm text-muted">משעה
              <select name="from" className={input} defaultValue={0}>{hours.map((h) => <option key={h}>{h}</option>)}</select>
            </label>
            <label className="text-sm text-muted">עד שעה
              <select name="to" className={input} defaultValue={10}>{hours.map((h) => <option key={h}>{h}</option>)}</select>
            </label>
          </div>
        </Card>

        <Card className="flex flex-col gap-3">
          <h2 className="font-bold">3. מהי הסיבה?</h2>
          <div className="grid grid-cols-2 gap-2">
            <label className={opt}><input type="radio" name="reason" value="sick" defaultChecked /> מחלה</label>
            <label className={opt}><input type="radio" name="reason" value="child_sick" /> מחלת ילד</label>
            <label className={opt}><input type="radio" name="reason" value="reserve" /> מילואים</label>
            <label className={opt}><input type="radio" name="reason" value="other" /> אחר</label>
          </div>
          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" name="open" /> מילואים ללא תאריך חזרה ידוע (נשאר פעיל עד עדכון חזרה)
          </label>
          <label className="text-sm text-muted">פירוט (אופציונלי, לא יוצג לתלמידים או למורים אחרים)
            <input name="note" maxLength={300} className={input} />
          </label>
        </Card>

        <div className="flex gap-3">
          <button className={btn + " flex-1 py-3.5 text-lg"}>שליחת הדיווח</button>
          <Link href="/teacher" className={btnGhost}>חזרה</Link>
        </div>
      </form>
    </Shell>
  );
}
