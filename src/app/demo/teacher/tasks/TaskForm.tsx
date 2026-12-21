"use client";

import { useState, useTransition } from "react";
import { Notice, btn, choice, input } from "@/components/ui";
import { dayIndex, formatShort, weekdayName } from "@/lib/dates";
import { useRouter } from "next/navigation";
import { requestTask } from "../_actions";

type Group = { id: string; subject: string; classes: string };
type Lesson = { groupId: string; day: number; period: number };
type Bell = { period: number; starts: string };

const KINDS = [
  ["exam", "✎", "מבחן", "מבחן או בוחן בכיתה"],
  ["assignment", "⚑", "עבודה להגשה", "תאריך הגשה"],
  ["other", "•", "אחר", "כותבים מה"],
] as const;
type Kind = (typeof KINDS)[number][0];

/** Three quick questions: what, for which group, when. Then it goes to the admin for approval. */
export function TaskForm({ groups, lessons, bells, today, defaultDate }: { groups: Group[]; lessons: Lesson[]; bells: Bell[]; today: string; defaultDate: string }) {
  const [kind, setKind] = useState<Kind>("exam");
  const [group, setGroup] = useState(groups.length === 1 ? groups[0].id : "");
  const [date, setDate] = useState(defaultDate);
  const [period, setPeriod] = useState<string>("");
  const [otherHour, setOtherHour] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();

  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const mine = validDate && group ? lessons.filter((l) => l.groupId === group && l.day === dayIndex(date)).map((l) => l.period).sort((a, b) => a - b) : [];
  const starts = (p: number) => bells.find((b) => b.period === p)?.starts.slice(0, 5) ?? "";
  const pick = (p: string, other = false) => { setPeriod(p); setOtherHour(other); };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError("");
        start(async () => { const r = requestTask(fd); if ("error" in r) setError(r.error); else router.push(r.url); });
      }}
      className="flex flex-col gap-5"
    >
      <fieldset>
        <legend className="mb-2 font-semibold">מה מוסיפים?</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {KINDS.map(([k, icon, label, hint]) => (
            <label key={k} className={choice + " !items-start !py-3"}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-md bg-primary text-white">{icon}</span>
              <span className="leading-tight">{label}<span className="block text-sm font-normal text-muted">{hint}</span></span>
            </label>
          ))}
        </div>
        {kind === "other" && (
          <label className="mt-3 flex flex-col gap-1 text-sm text-muted">מה בדיוק?
            <input name="what" required minLength={2} maxLength={60} autoFocus placeholder="למשל: הצגת פרויקט, סיור, בוחן בעל פה" className={input + " text-fg"} />
          </label>
        )}
      </fieldset>

      <fieldset>
        <legend className="mb-2 font-semibold">לאיזו קבוצה?</legend>
        {groups.length === 0 ? <p className="text-sm text-muted">לא נמצאו קבוצות שאת/ה מלמד/ת. פנו להנהלה.</p> : (
          <div className="grid gap-2 sm:grid-cols-2">
            {groups.map((g) => (
              <label key={g.id} className={choice}>
                <input type="radio" name="group" value={g.id} required checked={group === g.id} onChange={() => { setGroup(g.id); pick(""); }} className="sr-only" />
                <span className="min-w-0 leading-tight">{g.subject}<span className="block truncate text-sm font-normal text-muted">{g.classes}</span></span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">{kind === "assignment" ? "עד מתי מגישים?" : "מתי?"}</legend>
        <label className="flex flex-col gap-1 text-sm text-muted sm:w-64">{kind === "assignment" ? "תאריך הגשה" : "תאריך"}
          <input type="date" name="date" required min={today} value={date} onChange={(e) => { setDate(e.target.value); pick(""); }} className={input + " text-fg"} />
        </label>
        {validDate && <p className="text-sm text-muted">{weekdayName(date)}, {formatShort(date)}</p>}
        {kind !== "assignment" && validDate && group && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">באיזו שעה?</span>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="שעה">
              {mine.map((p) => (
                <label key={p} className={choice + " !min-h-9 !py-1"}>
                  <input type="radio" name="periodPick" checked={period === String(p) && !otherHour} onChange={() => pick(String(p))} className="sr-only" />
                  שעה {p} <span className="tnum text-sm font-normal text-muted">{starts(p)}</span>
                </label>
              ))}
              <label className={choice + " !min-h-9 !py-1"}>
                <input type="radio" name="periodPick" checked={period === "" && !otherHour} onChange={() => pick("")} className="sr-only" />בלי שעה מסוימת
              </label>
              <label className={choice + " !min-h-9 !py-1"}>
                <input type="radio" name="periodPick" checked={otherHour} onChange={() => pick("1", true)} className="sr-only" />שעה אחרת
              </label>
            </div>
            {mine.length === 0 && <p className="text-sm text-muted">אין לך שיעור עם הקבוצה הזו ביום הזה. אפשר לבחור &quot;שעה אחרת&quot; או לשלוח בלי שעה.</p>}
            {otherHour && (
              <label className="flex flex-col gap-1 text-sm text-muted sm:w-64">איזו שעה?
                <select value={period} onChange={(e) => setPeriod(e.target.value)} className={input + " text-fg"}>
                  {bells.filter((b) => b.period >= 1).map((b) => <option key={b.period} value={b.period}>שעה {b.period} ({b.starts.slice(0, 5)})</option>)}
                </select>
              </label>
            )}
          </div>
        )}
        <input type="hidden" name="period" value={kind === "assignment" ? "" : period} />
      </fieldset>

      <fieldset className="flex flex-col gap-3 rounded-xl border border-line bg-bg p-3.5">
        <legend className="px-1 font-semibold">חומר ותרגולים לתלמידים (לא חובה)</legend>
        <p className="-mt-1 text-sm text-muted">התלמידים ילחצו על המבחן או האירוע במערכת ויפתחו את מה שתצרפו כאן.</p>
        <label className="flex flex-col gap-1 text-sm text-muted">📚 {kind === "assignment" ? "הנחיות וחומר לעבודה" : "חומר למבחן / נושאים"}
          <textarea name="material" rows={3} maxLength={800} placeholder={kind === "assignment" ? "למשל: הנחיות לעבודה, מקורות מומלצים" : "למשל: נגזרות, פרק 4: כללי גזירה, נגזרת של מכפלה ומנה, משיק לגרף"} className={input + " text-fg"} />
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted">✏️ תרגולים וקישורים (שורה לכל תרגול או קישור)
          <textarea name="practice" rows={3} maxLength={800} placeholder={"למשל:\nתרגילים 1–8 בעמוד 112\nדף תרגול מסכם | https://..."} className={input + " text-fg"} />
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted">הערה נוספת
          <textarea name="details" rows={2} maxLength={300} placeholder={kind === "assignment" ? "למשל: להגיש בקלאסרום עד 23:59" : "למשל: מחשבון מותר"} className={input + " text-fg"} />
        </label>
      </fieldset>

      {error && <Notice tone="danger">{error}</Notice>}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending || groups.length === 0} className={btn + " px-8"}>{pending ? "מוסיף…" : "הוספה למערכת התלמידים"}</button>
        <span className="text-sm text-muted">זה מופיע מיד אצל התלמידים.</span>
      </div>
    </form>
  );
}
