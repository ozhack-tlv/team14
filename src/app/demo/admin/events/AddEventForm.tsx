"use client";

import { useState, useTransition } from "react";
import { Notice, btn, choice, input } from "@/components/ui";
import { useRouter } from "next/navigation";
import { addEvent } from "../_actions";

type Opt = { id: string; name: string };
type Bell = { period: number; starts: string; ends: string };

/** Add an extra lesson or an event at ANY time (bell periods are only a shortcut to fill the times). */
export function AddEventForm({ grades, classes, teachers, rooms, bells, date, classId, today }: {
  grades: Opt[]; classes: (Opt & { gradeId: string })[]; teachers: Opt[]; rooms: string[]; bells: Bell[];
  date: string; classId?: string; today: string;
}) {
  const [kind, setKind] = useState<"lesson" | "event">("event");
  const [scope, setScope] = useState<"school" | "grades" | "classes">("classes");
  const [allDay, setAllDay] = useState(false);
  const [starts, setStarts] = useState("");
  const [ends, setEnds] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const isLesson = kind === "lesson";
  const timesOff = !isLesson && allDay;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError("");
        start(async () => { const r = addEvent(fd); if (typeof r === "string") router.push(r); else if (r?.error) setError(r.error); });
      }}
      className="flex flex-col gap-5"
    >
      <fieldset>
        <legend className="mb-2 font-semibold">מה מוסיפים?</legend>
        <div className="grid grid-cols-2 gap-2">
          {([["event", "★", "אירוע", "טקס, טיול, הרצאה, אסיפה"], ["lesson", "+", "שיעור נוסף", "תגבור, שיעור השלמה"]] as const).map(([k, icon, label, hint]) => (
            <label key={k} className={choice + " !items-start !py-3"}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-md bg-success text-white">{icon}</span>
              <span className="leading-tight">{label}<span className="block text-sm font-normal text-muted">{hint}</span></span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex flex-col gap-1 font-semibold">
        {isLesson ? "איזה שיעור?" : "איזה אירוע?"}
        <input name="title" required minLength={2} maxLength={80} placeholder={isLesson ? "למשל: תגבור במתמטיקה" : "למשל: טקס יום הזיכרון"} className={input + " font-normal"} />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">מתי?</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm text-muted">תאריך
            <input type="date" name="date" required min={today} defaultValue={date} className={input + " text-fg"} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-muted">משעה
            <input type="time" name="starts" dir="ltr" required={!timesOff} disabled={timesOff} value={starts} onChange={(e) => setStarts(e.target.value)} className={input + " text-fg disabled:opacity-50"} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-muted">עד שעה
            <input type="time" name="ends" dir="ltr" required={!timesOff} disabled={timesOff} value={ends} onChange={(e) => setEnds(e.target.value)} className={input + " text-fg disabled:opacity-50"} />
          </label>
        </div>
        {!timesOff && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm text-muted">או לפי שעת שיעור:</span>
            {bells.filter((b) => b.period >= 1).map((b) => (
              <button key={b.period} type="button" onClick={() => { setStarts(b.starts.slice(0, 5)); setEnds(b.ends.slice(0, 5)); }}
                aria-pressed={starts === b.starts.slice(0, 5) && ends === b.ends.slice(0, 5)}
                className="rounded-md border border-line px-2 py-1 text-sm transition-colors hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:font-semibold">
                {b.period}
              </button>
            ))}
          </div>
        )}
        {!isLesson && (
          <label className="flex w-fit items-center gap-2 text-sm">
            <input type="checkbox" name="allday" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="size-4" />
            כל היום (בלי שעה מסוימת)
          </label>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">למי?</legend>
        <div className="flex flex-wrap gap-2">
          {([["school", "כל בית הספר"], ["grades", "שכבות"], ["classes", "כיתות"]] as const).map(([k, label]) => (
            <label key={k} className={choice}>
              <input type="radio" name="scope" value={k} checked={scope === k} onChange={() => setScope(k)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
        {scope === "grades" && (
          <div role="group" aria-label="שכבות" className="flex flex-wrap gap-1.5 rounded-lg bg-bg p-2">
            {grades.map((g) => (
              <label key={g.id} className={choice + " !min-h-9 !px-3 !py-1"}>
                <input type="checkbox" name="t" value={g.id} className="sr-only" />{g.name}
              </label>
            ))}
          </div>
        )}
        {scope === "classes" && (
          <div className="flex flex-col gap-1.5 rounded-lg bg-bg p-2">
            {grades.map((g) => {
              const list = classes.filter((c) => c.gradeId === g.id);
              if (!list.length) return null;
              return (
                <div key={g.id} role="group" aria-label={`שכבה ${g.name}`} className="flex flex-wrap items-center gap-1.5">
                  <span className="w-8 text-sm font-bold text-muted">{g.name}</span>
                  {list.map((c) => (
                    <label key={c.id} className={choice + " !min-h-9 !px-2.5 !py-1"}>
                      <input type="checkbox" name="t" value={c.id} defaultChecked={c.id === classId} className="sr-only" />{c.name}
                    </label>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm text-muted">{isLesson ? "מורה" : "אחראי/ת"} (לא חובה)
          <select name="teacher" defaultValue="" className={input + " text-fg"}>
            <option value="">בלי</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted">מקום (לא חובה)
          <input name="room" list="room-list" maxLength={40} placeholder="למשל: אולם, חדר 21" className={input + " text-fg"} />
          <datalist id="room-list">{rooms.map((r) => <option key={r} value={r} />)}</datalist>
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm text-muted">מה חשוב שהתלמידים ידעו? (לא חובה)
        <textarea name="details" rows={2} maxLength={300} placeholder="למשל: להביא כובע ומים" className={input + " text-fg"} />
      </label>

      {error && <Notice tone="danger">{error}</Notice>}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className={btn + " px-8"}>{pending ? "מוסיף…" : "הוספה למערכת"}</button>
        <span className="text-sm text-muted">יופיע אצל התלמידים מיד.</span>
      </div>
    </form>
  );
}
