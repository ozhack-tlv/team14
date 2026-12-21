"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Notice, btn, btnGhost, input } from "@/components/ui";
import { dayIndex, formatShort, nextSchoolDay, todayIL, weekdayName } from "@/lib/dates";
import { DemoLoading, DemoShell, teacherNav, useDemoTeacher } from "@/app/demo/_lib/ui";
import { reportAbsence } from "../_actions";

const ERRORS: Record<string, string> = {
  date: "התאריך לא תקין. בחרו תאריך מהלוח ושלחו שוב.",
  hours: "טווח השעות לא תקין: שעת ההתחלה צריכה להיות לפני שעת הסיום או שווה לה.",
  reason: "לא נבחרה סיבה. בחרו סיבה ושלחו שוב.",
  note: "בחרתם \"אחר\": כתבו בכמה מילים במה מדובר (רק ההנהלה רואה) ושלחו שוב.",
  past: "התאריך כבר עבר. בחרו היום או יום עתידי.",
  noschool: "ביום שנבחר אין לימודים. בחרו יום לימודים אחר.",
};
const hours = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const opt = "flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2.5 transition-colors hover:border-primary has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary";

export default function DemoAbsencePage() {
  const s = useDemoTeacher();
  const sp = useSearchParams();
  const router = useRouter();
  if (!s) return <DemoLoading nav={teacherNav} />;
  const { user } = s;
  const errKey = sp.get("error");
  const err = errKey ? ERRORS[errKey] : null;
  const today = todayIL();
  const todayIsSchool = dayIndex(today) <= 4;
  const next = nextSchoolDay();
  const v = (k: string) => sp.get(k) ?? "";
  const when = v("when") || "tomorrow", reason = v("reason") || "sick", ranged = v("hours") === "range";

  return (
    <DemoShell nav={teacherNav} who={user.name}>
      <form onSubmit={(e) => { e.preventDefault(); router.push(reportAbsence(new FormData(e.currentTarget))); }} className="mx-auto flex max-w-xl flex-col gap-4">
        <h1 className="text-2xl font-bold">דיווח על היעדרות</h1>
        {err && <Notice tone="danger">{err}</Notice>}

        <fieldset className="flex flex-col gap-2 rounded-xl border border-line bg-card p-4">
          <legend className="px-1 text-sm font-bold">מתי?</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {todayIsSchool && <label className={opt}><input id="w-today" type="radio" name="when" value="today" defaultChecked={when === "today"} className="size-4 accent-[var(--color-primary)]" /> <span>היום<span className="block text-xs text-muted">{formatShort(today)}</span></span></label>}
            <label className={opt}><input id="w-next" type="radio" name="when" value="tomorrow" defaultChecked={when === "tomorrow"} className="size-4 accent-[var(--color-primary)]" /> <span>יום הלימודים הבא<span className="block text-xs text-muted">{weekdayName(next)} {formatShort(next)}</span></span></label>
            <label className={opt}><input id="w-date" type="radio" name="when" value="date" defaultChecked={when === "date"} className="size-4 accent-[var(--color-primary)]" /> תאריך אחר</label>
          </div>
          <label className="hidden [form:has(#w-date:checked)_&]:grid text-sm text-muted">התאריך
            <input type="date" name="date" min={today} defaultValue={v("date") || next} className={input + " mt-1"} />
          </label>
        </fieldset>

        <fieldset className="flex flex-col gap-2 rounded-xl border border-line bg-card p-4">
          <legend className="px-1 text-sm font-bold">אילו שעות?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className={opt}><input id="h-all" type="radio" name="hours" value="all" defaultChecked={!ranged} className="size-4 accent-[var(--color-primary)]" /> כל היום</label>
            <label className={opt}><input id="h-range" type="radio" name="hours" value="range" defaultChecked={ranged} className="size-4 accent-[var(--color-primary)]" /> חלק מהיום</label>
          </div>
          <div className="hidden [form:has(#h-range:checked)_&]:grid grid-cols-2 gap-3 pt-1">
            <label className="text-sm text-muted">משעה
              <select name="from" defaultValue={v("from") || "1"} className={input + " mt-1"}>{hours.map((h) => <option key={h} value={h}>שעה {h}</option>)}</select>
            </label>
            <label className="text-sm text-muted">עד שעה
              <select name="to" defaultValue={v("to") || "4"} className={input + " mt-1"}>{hours.map((h) => <option key={h} value={h}>שעה {h}</option>)}</select>
            </label>
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2 rounded-xl border border-line bg-card p-4">
          <legend className="px-1 text-sm font-bold">סיבה</legend>
          <div className="grid grid-cols-2 gap-2">
            {([["sick", "מחלה"], ["child_sick", "מחלת ילד"], ["reserve", "מילואים"], ["other", "אחר"]] as const).map(([val, label]) => (
              <label key={val} className={opt}><input id={"r-" + val} type="radio" name="reason" value={val} defaultChecked={reason === val} className="size-4 accent-[var(--color-primary)]" /> {label}</label>
            ))}
          </div>
          <p className="hidden [form:has(#r-reserve:checked)_&]:block rounded-lg bg-primary-soft p-2.5 text-sm text-primary-strong">
            במילואים ההיעדרות ממשיכה אוטומטית כל יום עד שלוחצים &quot;חזרתי ממילואים&quot; בדף הבית. לא צריך לדווח כל בוקר.
          </p>
          <label className="text-sm text-muted">
            <span className="inline [form:has(#r-other:checked)_&]:hidden">הערה להנהלה (לא חובה)</span>
            <span className="hidden font-semibold text-fg [form:has(#r-other:checked)_&]:inline">במה מדובר? (חובה, רק ההנהלה רואה)</span>
            <textarea name="note" rows={2} maxLength={300} defaultValue={v("note")} className={input + " mt-1"} />
          </label>
        </fieldset>

        <div className="flex items-center gap-3">
          <button className={btn + " flex-1"}>שליחת דיווח</button>
          <Link href="/demo/teacher" className={btnGhost}>ביטול</Link>
        </div>
      </form>
    </DemoShell>
  );
}
