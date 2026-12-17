import { connection } from "next/server";
import { Suspense } from "react";
import { Shell, Skeleton, btn, btnGhost, input } from "@/components/ui";
import { dayIndex, formatShort, nextSchoolDay, todayIL, weekdayName } from "@/lib/dates";
import { requireTeacher } from "@/lib/auth";
import { reportAbsence } from "../actions";
import { teacherNav as nav } from "@/lib/nav";
import Link from "next/link";

const ERRORS: Record<string, string> = {
  date: "התאריך לא תקין או שכבר עבר.",
  hours: "טווח השעות לא תקין.",
  reason: "יש לבחור סיבת היעדרות.",
  note: "בבחירת \"אחר\" צריך לכתוב במה מדובר.",
  past: "אי אפשר לדווח על יום שכבר עבר.",
  noschool: "ביום הזה אין לימודים.",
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
  const today = todayIL();
  const todayIsSchool = dayIndex(today) <= 4;
  const next = nextSchoolDay();
  // Fields appear only when the choice needs them (CSS :has, works without JavaScript). Classes are literal so Tailwind sees them.
  return (
    <Shell nav={nav} who={user.name} switchTo={user.isAdmin ? { href: "/admin", label: "ניהול בית הספר" } : undefined}>
      <form action={reportAbsence} className="mx-auto flex max-w-xl flex-col gap-4">
        <h1 className="text-2xl font-bold sm:text-3xl">דיווח על היעדרות</h1>
        {err && <p role="alert" className="rounded-xl bg-danger-soft p-3 text-danger">{err}</p>}

        <fieldset className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-4">
          <legend className="px-1 font-bold">מתי?</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {todayIsSchool && <label className={opt}><input id="w-today" type="radio" name="when" value="today" /> <span>היום<span className="block text-xs text-muted">{formatShort(today)}</span></span></label>}
            <label className={opt}><input id="w-next" type="radio" name="when" value="tomorrow" defaultChecked /> <span>יום הלימודים הבא<span className="block text-xs text-muted">{weekdayName(next)} {formatShort(next)}</span></span></label>
            <label className={opt}><input id="w-date" type="radio" name="when" value="date" /> תאריך אחר</label>
          </div>
          <label className={"hidden [form:has(#w-date:checked)_&]:grid  text-sm text-muted"}>התאריך
            <input type="date" name="date" min={today} className={input} />
          </label>
          <label className="grid text-sm text-muted [form:has(#r-reserve:checked):has(#open:checked)_&]:hidden">כמה ימי לימודים?
            <input type="number" name="days" min={1} max={30} defaultValue={1} className={input + " !w-28"} />
          </label>
        </fieldset>

        <fieldset className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-4">
          <legend className="px-1 font-bold">באילו שעות?</legend>
          <div className="grid grid-cols-2 gap-2">
            <label className={opt}><input type="radio" name="hours" value="all" defaultChecked /> כל היום</label>
            <label className={opt}><input id="h-range" type="radio" name="hours" value="range" /> רק חלק מהיום</label>
          </div>
          <div className={"hidden [form:has(#h-range:checked)_&]:grid  grid-cols-2 gap-2"}>
            <label className="text-sm text-muted">משעה
              <select name="from" className={input} defaultValue={1}>{hours.map((h) => <option key={h}>{h}</option>)}</select>
            </label>
            <label className="text-sm text-muted">עד שעה (כולל)
              <select name="to" className={input} defaultValue={4}>{hours.map((h) => <option key={h}>{h}</option>)}</select>
            </label>
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-4">
          <legend className="px-1 font-bold">הסיבה</legend>
          <div className="grid grid-cols-2 gap-2">
            <label className={opt}><input type="radio" name="reason" value="sick" defaultChecked /> מחלה</label>
            <label className={opt}><input type="radio" name="reason" value="child_sick" /> מחלת ילד</label>
            <label className={opt}><input id="r-reserve" type="radio" name="reason" value="reserve" /> מילואים</label>
            <label className={opt}><input id="r-other" type="radio" name="reason" value="other" /> אחר</label>
          </div>
          <label className={"hidden [form:has(#r-reserve:checked)_&]:grid  grid-cols-[auto_1fr] items-center gap-2 text-sm"}>
            <input id="open" type="checkbox" name="open" className="size-4" /> אין עדיין תאריך חזרה. תעדכנו בדף הבית כשתחזרו.
          </label>
          <label className={"hidden [form:has(#r-other:checked)_&]:grid  text-sm text-muted"}>במה מדובר? (רק ההנהלה רואה)
            <input name="note" maxLength={300} className={input} />
          </label>
          <p className="text-xs text-muted">הסיבה לא מוצגת לתלמידים או למורים אחרים.</p>
        </fieldset>

        <p className="text-sm text-muted">דיווח אחרי 20:00 על יום הלימודים הבא נרשם כמאוחר. ההנהלה תטפל בו בנפרד, והתלמידים יראו שינוי רק אחרי פרסום.</p>
        <div className="flex gap-3">
          <button className={btn + " flex-1 text-lg"}>שליחת הדיווח</button>
          <Link href="/teacher" className={btnGhost}>ביטול</Link>
        </div>
      </form>
    </Shell>
  );
}
