"use client";

import { useState, type Dispatch } from "react";
import { Badge, StateTag, btn, btnGhost, btnGhostSm, btnSm } from "@/components/ui";
import type { Action } from "./DemoApp";
import {
  BELLS, FIXED, GROUPS, REASONS, TEACHERS, lessonById, rank, studentDay,
  type Candidate, type Case, type Group, type Reason, type Role, type State,
} from "./data";

type Props = { state: State; dispatch: Dispatch<Action>; go: (r: Role) => void };
// times are isolated as left-to-right so a range never flips inside Hebrew text
export const time = (p: number) => `\u2066${BELLS[p][0]}–${BELLS[p][1]}\u2069`;

/** One line telling a first-time visitor what this screen is and what to try next. */
function Hint({ children, next }: { children: React.ReactNode; next?: { label: string; onClick: () => void } }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg bg-card px-3 py-2 text-sm text-muted ring-1 ring-line">
      <p className="min-w-0 flex-1">{children}</p>
      {next && <button type="button" onClick={next.onClick} className="font-semibold text-primary underline-offset-2 hover:underline">{next.label}</button>}
    </div>
  );
}

function PeriodBox({ p, tone = "plain" }: { p: number; tone?: "plain" | "danger" }) {
  return (
    <div className="flex flex-col items-center">
      <span className={`grid size-9 place-items-center rounded-md text-base font-bold ${tone === "danger" ? "bg-danger text-white" : "bg-primary-soft text-primary-strong"}`}>{p}</span>
      <span dir="ltr" className="tnum mt-0.5 text-[11px] leading-tight text-muted">{BELLS[p][0]}</span>
    </div>
  );
}

/* ───────────── Student ───────────── */

export function StudentView({ state, dispatch, go }: Props) {
  const rows = studentDay(state);
  const live = rows.filter((r) => r.state !== "cancelled");
  const first = live[0]?.lesson.period ?? 1, last = live[live.length - 1]?.lesson.period ?? 7;
  const changes = rows.filter((r) => r.state !== "regular").length;
  const lateStart = rows.find((r) => r.lesson.period === 1)?.state === "cancelled";
  const pick = (slot: "a" | "b", options: Group[]) => (
    <div className="flex rounded-lg border border-line bg-bg p-0.5" role="group" aria-label={slot === "a" ? "מגמה ראשונה" : "מגמה שנייה"}>
      {options.map((g) => {
        const on = state.majors[slot] === g;
        return (
          <button key={g} type="button" aria-pressed={on} onClick={() => dispatch({ type: "major", slot, value: g })}
            className={`min-h-9 flex-1 rounded-md px-2.5 text-sm font-semibold transition-colors ${on ? "bg-card text-primary shadow-[0_0_0_1px_var(--color-line)]" : "text-muted hover:text-fg"}`}>
            {GROUPS[g]}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      <Hint next={{ label: "לדיווח כמורה", onClick: () => go("teacher") }}>המערכת האישית של תלמיד/ה בי׳2, רק עם המגמות שלו/ה. נסו להחליף מגמה.</Hint>

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-3xl font-bold">י׳2</h1>
          <Badge>חטיבה עליונה</Badge>
        </div>
        <p className="text-sm text-muted">המערכת שלי, היום</p>
      </div>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-semibold">המגמות שלי</legend>
        <div className="grid grid-cols-2 gap-2">{pick("a", ["bio", "phys"])}{pick("b", ["cs", "chem"])}</div>
      </fieldset>

      {lateStart && (
        <div className="enter flex items-center gap-3 rounded-xl bg-success-soft px-4 py-3 text-success">
          <svg aria-hidden viewBox="0 0 24 24" className="size-9 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" /><path d="M15 4h3l-3 3.5h3" />
          </svg>
          <div>
            <p className="text-lg font-bold leading-snug">מתחילים ב-{BELLS[first][0]} — אפשר לישון עוד שעה!</p>
            <p className="text-sm">השיעור הראשון (מתמטיקה) בוטל.</p>
          </div>
        </div>
      )}

      <section aria-labelledby="day-h" className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-3">
          <div>
            <h2 id="day-h" className="text-lg font-bold">היום</h2>
            <p className="text-xs text-muted">מערכת מעודכנת, מתעדכנת בזמן אמת</p>
          </div>
          <dl className="flex gap-4 text-sm">
            <div><dt className="text-xs text-muted">מתחילים</dt><dd dir="ltr" className="tnum text-end text-lg font-bold">{BELLS[first][0]}</dd></div>
            <div><dt className="text-xs text-muted">מסיימים</dt><dd dir="ltr" className="tnum text-end text-lg font-bold">{BELLS[last][1]}</dd></div>
            <div><dt className="text-xs text-muted">שינויים</dt><dd className={`tnum text-lg font-bold ${changes ? "text-primary" : ""}`}>{changes}</dd></div>
          </dl>
        </div>
        <ol className="divide-y divide-line">
          {rows.map((r) => {
            const cls = r.state === "cancelled" ? "cancelled !ps-3"
              : r.state === "substitute" ? "border-s-4 border-warn bg-warn-soft/70 !ps-3"
              : r.state === "room" ? "border-s-4 border-primary bg-primary-soft/70 !ps-3"
              : r.state === "pending" ? "draft-frame bg-warn-soft/30" : "";
            return (
              <li key={r.lesson.id} className={`enter grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 px-4 py-3 ${cls}`}>
                <PeriodBox p={r.lesson.period} tone={r.state === "cancelled" ? "danger" : "plain"} />
                <div className="flex min-w-0 flex-col gap-1 self-center">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={`font-semibold ${r.state === "cancelled" ? "text-danger line-through decoration-1" : ""}`}>{r.lesson.subject}</span>
                    {r.lesson.group && <span className="text-xs text-muted">(מגמה)</span>}
                    {r.state === "cancelled" && <StateTag state="cancelled" />}
                    {r.state === "substitute" && <StateTag state="substitute" />}
                    {r.state === "room" && <StateTag state="room" />}
                    {r.state === "pending" && <StateTag state="draft" text="מתעדכן" />}
                  </div>
                  <p className={`text-sm ${r.state === "cancelled" ? "font-medium text-danger" : "text-muted"}`}>
                    {r.state === "cancelled" ? "השיעור לא מתקיים"
                      : r.state === "pending" ? `${r.teacher} נעדר/ת היום. ההנהלה משבצת מחליף/ה.`
                      : r.state === "room" ? <>{r.teacher}, <span className="font-semibold text-primary-strong">חדר חדש: {r.room}</span></>
                      : r.state === "substitute" ? <><span className="font-semibold text-warn">{r.teacher}</span> ({r.note}), {r.room}</>
                      : `${r.teacher}, ${r.room}`}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

/* ───────────── Teacher (the one who reports) ───────────── */

export function TeacherView({ state, dispatch, go }: Props) {
  const [reason, setReason] = useState<Reason | null>(null);
  const [scope, setScope] = useState<"day" | "from5" | null>(null);
  const c = state.cases.find((x) => x.lessonId === "l6");
  const step = !reason ? 1 : !scope ? 2 : 3;
  const chip = (on: boolean) => `min-h-12 rounded-lg border px-3 py-2 text-start font-semibold transition-colors ${on ? "border-primary bg-primary-soft text-primary-strong" : "border-line-strong/40 bg-card hover:border-primary"}`;

  return (
    <div className="flex flex-col gap-4">
      <Hint next={c ? { label: "ללוח הבקרה", onClick: () => go("admin") } : undefined}>
        {c ? "הדיווח הגיע להנהלה. עכשיו עברו ללוח הבקרה ושבצו מחליף/ה." : "מיכל אברהם חולה היום. דיווח היעדרות לוקח 3 לחיצות."}
      </Hint>
      <div>
        <h1 className="text-2xl font-bold">שלום, מיכל אברהם</h1>
        <p className="text-muted">מורה לספרות, חטיבה עליונה</p>
      </div>

      {!c ? (
        <section aria-labelledby="rep-h" className="rounded-xl border border-line bg-card p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="rep-h" className="text-lg font-bold">דיווח על היעדרות</h2>
            <ol aria-label={`שלב ${step} מתוך 3`} className="flex gap-1">
              {[1, 2, 3].map((n) => <li key={n} aria-hidden className={`h-1.5 w-7 rounded-full ${n <= step ? "bg-primary" : "bg-line"}`} />)}
            </ol>
          </div>

          <fieldset className="mt-3">
            <legend className="mb-2 text-sm font-semibold"><span className="tnum text-primary">1.</span> מה הסיבה?</legend>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(REASONS) as Reason[]).map((r) => (
                <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)} className={chip(reason === r)}>{REASONS[r]}</button>
              ))}
            </div>
          </fieldset>

          {reason && (
            <fieldset className="enter mt-4">
              <legend className="mb-2 text-sm font-semibold"><span className="tnum text-primary">2.</span> מתי?</legend>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" aria-pressed={scope === "day"} onClick={() => setScope("day")} className={chip(scope === "day")}>היום, כל היום</button>
                <button type="button" aria-pressed={scope === "from5"} onClick={() => setScope("from5")} className={chip(scope === "from5")}>היום, משעה 5</button>
              </div>
            </fieldset>
          )}

          {reason && scope && (
            <div className="enter mt-4 flex flex-col gap-3">
              <p className="rounded-lg bg-bg px-3 py-2 text-sm">יושפע שיעור אחד: <span className="font-semibold">שעה 6, ספרות, י׳2</span>. ההנהלה תשבץ מחליף/ה, ואין צורך לעשות שום דבר נוסף.</p>
              <button type="button" onClick={() => dispatch({ type: "report", reason, scope })} className={btn + " w-full text-lg"}>
                <span className="tnum">3.</span> שליחת הדיווח
              </button>
            </div>
          )}
        </section>
      ) : (
        <CaseTimeline c={c} who="teacher" onUndo={() => { setReason(null); setScope(null); dispatch({ type: "unreport" }); }} />
      )}

      <section aria-labelledby="t-day" className="rounded-xl border border-line bg-card">
        <h2 id="t-day" className="border-b border-line px-4 py-2.5 font-bold">המערכת שלי היום</h2>
        <div className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 px-4 py-3">
          <PeriodBox p={6} />
          <div className="self-center">
            <p className="font-semibold">ספרות, י׳2 {c && (c.sub ? <StateTag state="substitute" text={`מחליף/ה: ${TEACHERS[c.sub].name}`} /> : <StateTag state="draft" text="מחפשים מחליף/ה" />)}</p>
            <p className="text-sm text-muted">{time(6)}, חדר 21</p>
          </div>
        </div>
      </section>
    </div>
  );
}

/** Where a report stands: sent, substitute assigned, substitute confirmed. */
function CaseTimeline({ c, who, onUndo }: { c: Case; who: "teacher"; onUndo: () => void }) {
  const steps: [boolean, string][] = [
    [true, `הדיווח נשלח להנהלה ב-${c.reportedAt} (${REASONS[c.reason]})`],
    [!!c.sub, c.sub ? `ההנהלה שיבצה מחליף/ה: ${TEACHERS[c.sub].name}` : "ההנהלה משבצת מחליף/ה"],
    [c.status === "confirmed", c.status === "confirmed" ? `${TEACHERS[c.sub!].name} אישר/ה. התלמידים כבר רואים את השינוי.` : "המחליף/ה מאשר/ת"],
  ];
  return (
    <section aria-label="מצב הדיווח" className="enter rounded-xl border border-success/30 bg-success-soft/60 p-4">
      <p className="text-lg font-bold text-success">הדיווח נשלח. החלמה מהירה!</p>
      <ol className="mt-3 flex flex-col gap-2">
        {steps.map(([done, text], i) => (
          <li key={i} className="flex items-start gap-2.5 text-sm">
            <span aria-hidden className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${done ? "bg-success text-white" : "border-[1.5px] border-dashed border-line-strong text-muted"}`}>{done ? "✓" : i + 1}</span>
            <span className={done ? "font-medium" : "text-muted"}>{text}</span>
          </li>
        ))}
      </ol>
      {who === "teacher" && <button type="button" onClick={onUndo} className={btnGhostSm + " mt-3"}>ביטול הדיווח (אני מגיעה בכל זאת)</button>}
    </section>
  );
}

/* ───────────── Admin ───────────── */

export function AdminView({ state, dispatch, go }: Props) {
  const open = state.cases.filter((c) => c.status === "open");
  const handled = state.cases.filter((c) => c.status !== "open");
  const absentCount = 3 + state.cases.filter((c) => c.absent === "michal").length;
  const fixedCount = Object.keys(FIXED.cancelled).length + Object.keys(FIXED.substitute).length + Object.keys(FIXED.room).length;
  const michalReported = state.cases.some((c) => c.absent === "michal");

  return (
    <div className="flex flex-col gap-4">
      <Hint next={handled.some((c) => c.sub === "noa" && c.status === "assigned") ? { label: "למורה המחליפה", onClick: () => go("sub") } : undefined}>
        {open.length ? "המערכת כבר בחרה את המחליף/ה הכי מתאים/ה לכל שיעור פתוח. לחיצה אחת ומשבצים." : "כל השיעורים מטופלים. בדקו מה רואים התלמיד/ה והמחליף/ה."}
      </Hint>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-sm text-muted">לוח בקרה</p>
          <h1 className="text-2xl font-bold">היום, חטיבה עליונה</h1>
        </div>
      </div>

      <dl className="grid grid-cols-3 overflow-hidden rounded-xl border border-line bg-card">
        {([["דורשים טיפול", open.length, open.length > 0], ["מורים נעדרים", absentCount, false], ["טופלו", fixedCount + handled.length, false]] as const).map(([label, n, alert], i) => (
          <div key={label} className={`px-3 py-2.5 ${i ? "border-s border-line" : ""}`}>
            <dd className={`tnum text-2xl font-bold ${alert ? "text-danger" : ""}`}>{n}</dd>
            <dt className="text-xs text-muted sm:text-sm">{label}</dt>
          </div>
        ))}
      </dl>

      {open.length ? open.map((c) => <OpenCase key={c.lessonId} c={c} state={state} dispatch={dispatch} />) : (
        <div className="enter rounded-xl border border-success/30 bg-success-soft/60 px-4 py-4">
          <p className="font-bold text-success">אין שיעורים פתוחים. הכל מטופל.</p>
          {!michalReported && (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
              <span>רוצים לראות עוד אחד?</span>
              <button type="button" onClick={() => dispatch({ type: "report", reason: "sick", scope: "day" })} className={btnSm}>מיכל מדווחת על מחלה</button>
            </div>
          )}
        </div>
      )}

      <section aria-labelledby="done-h" className="rounded-xl border border-line bg-card">
        <h2 id="done-h" className="border-b border-line px-4 py-2.5 font-bold">טופלו היום</h2>
        <ul className="divide-y divide-line text-sm">
          {handled.map((c) => {
            const l = lessonById(c.lessonId);
            return (
              <li key={c.lessonId} className="enter flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2.5">
                <span className="font-semibold">שעה {l.period}, {l.subject}</span>
                <StateTag state="substitute" text={`מילוי מקום: ${TEACHERS[c.sub!].name}`} />
                {c.status === "confirmed" ? <Badge tone="success">✓ אושר</Badge> : <Badge tone="warn">ממתין לאישור המחליף/ה</Badge>}
              </li>
            );
          })}
          <li className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2.5"><span className="font-semibold">שעה 1, מתמטיקה</span><StateTag state="cancelled" /><span className="basis-full text-muted">{FIXED.cancelled.l1}</span></li>
          <li className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2.5"><span className="font-semibold">שעה 3, אנגלית</span><StateTag state="substitute" text="מילוי מקום: אורית בן דוד" /><span className="basis-full text-muted">רחל גרין במילואים.</span></li>
          <li className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2.5"><span className="font-semibold">שעה 4, היסטוריה</span><StateTag state="room" text="חדר אחר: ספרייה" /><span className="basis-full text-muted">חדר 21 תפוס לבחינת בגרות.</span></li>
        </ul>
      </section>
    </div>
  );
}

function OpenCase({ c, state, dispatch }: { c: Case; state: State; dispatch: Dispatch<Action> }) {
  const l = lessonById(c.lessonId);
  const ranked = rank(state, c.lessonId);
  const best = ranked.find((x) => x.available);
  const others = ranked.filter((x) => x !== best).slice(0, 6);
  const assign = (sub: string) => dispatch({ type: "assign", lessonId: c.lessonId, sub });
  return (
    <section aria-labelledby={`case-${c.lessonId}`} className="enter overflow-hidden rounded-xl border border-danger/30 bg-card">
      <div className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 border-b border-line bg-danger-soft/50 px-4 py-3">
        <PeriodBox p={l.period} tone="danger" />
        <div className="self-center">
          <h2 id={`case-${c.lessonId}`} className="font-bold">{l.subject}, י׳2 <Badge tone="danger">אין מחליף/ה עדיין</Badge></h2>
          <p className="text-sm text-muted">{TEACHERS[l.teacher].name} נעדר/ת ({REASONS[c.reason]}), דווח ב-{c.reportedAt}. {time(l.period)}, {l.room}.</p>
          {c.declined.length > 0 && <p className="text-sm text-warn">{c.declined.map((d) => TEACHERS[d].name).join(", ")} לא יכול/ה. הנה ההצעה הבאה.</p>}
        </div>
      </div>

      {best && (
        <div className="p-4">
          <p className="text-sm font-semibold text-success">המחליף/ה המתאים/ה ביותר</p>
          <div className="mt-1 flex items-end justify-between gap-3">
            <p className="text-2xl font-bold">{best.name}</p>
            <Score c={best} />
          </div>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {best.good.map((g) => <li key={g}><Badge tone="success">✓ {g}</Badge></li>)}
            {best.bad.map((b) => <li key={b}><Badge tone="warn">{b}</Badge></li>)}
          </ul>
          <button type="button" onClick={() => assign(best.id)} className={btn + " mt-3 w-full text-lg"}>אשר שיבוץ</button>
        </div>
      )}

      <details className="border-t border-line">
        <summary className="disclose px-4 py-2.5 text-sm font-semibold text-primary">עוד מועמדים ולמה הם לא ראשונים</summary>
        <ul className="divide-y divide-line border-t border-line">
          {others.map((x) => (
            <li key={x.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <p className={`font-semibold ${x.available ? "" : "text-muted"}`}>{x.name}</p>
                <p className="text-xs text-muted">{[...x.bad, ...x.good.filter((g) => g !== "פנוי/ה בשעה הזו")].join(", ")}</p>
              </div>
              <Score c={x} small />
              {x.available ? <button type="button" onClick={() => assign(x.id)} className={btnGhostSm}>שיבוץ</button> : <span className="w-[3.75rem] text-center text-xs text-muted">לא זמין/ה</span>}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

function Score({ c, small }: { c: Candidate; small?: boolean }) {
  const pct = Math.max(0, Math.min(100, (c.score / 80) * 100));
  return (
    <div className={`flex shrink-0 flex-col items-end ${small ? "w-14" : "w-24"}`} aria-label={`ציון התאמה ${c.score} מתוך 80`}>
      <span className={`tnum font-bold ${small ? "text-sm" : "text-lg"} ${c.available ? "text-success" : "text-muted"}`}>{c.score}</span>
      <span aria-hidden className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-line"><span className={`block h-full rounded-full ${c.available ? "bg-success" : "bg-line-strong"}`} style={{ width: `${pct}%` }} /></span>
    </div>
  );
}

/* ───────────── Substitute ───────────── */

export function SubView({ state, dispatch, go }: Props) {
  const mine = state.cases.filter((c) => c.sub === "noa" && c.status !== "open");
  const waiting = mine.filter((c) => c.status === "assigned");
  const day = [
    { p: 4, text: "היסטוריה, י׳2", where: "ספרייה (חדר חדש)" },
    { p: 7, text: "ספרות, י׳4", where: "חדר 14" },
    ...mine.map((c) => { const l = lessonById(c.lessonId); return { p: l.period, text: `${l.subject}, י׳2 (מילוי מקום)`, where: l.room, sub: true }; }),
  ].sort((a, b) => a.p - b.p);

  return (
    <div className="flex flex-col gap-4">
      <Hint next={mine.length && !waiting.length ? { label: "למערכת של התלמיד/ה", onClick: () => go("student") } : undefined}>
        {waiting.length ? "נועה קיבלה התראה לטלפון. אישור בלחיצה אחת." : mine.length ? "הכל מאושר. התלמידים כבר רואים את המחליפה במערכת." : "כשההנהלה תשבץ את נועה, ההתראה תופיע כאן ובטלפון."}
      </Hint>
      <div>
        <h1 className="text-2xl font-bold">שלום, נועה שפירא</h1>
        <p className="text-muted">מורה להיסטוריה ולספרות</p>
      </div>

      {mine.length === 0 && (
        <div className="rounded-xl border border-dashed border-line bg-card px-4 py-5 text-center">
          <p className="font-semibold">אין שיבוצים חדשים</p>
          <p className="mt-1 text-sm text-muted">כשמשבצים אותך למילוי מקום, מגיעה התראה מיידית.</p>
          <button type="button" onClick={() => go("admin")} className={btnGhostSm + " mt-3"}>ללוח הבקרה, לשבץ את נועה</button>
        </div>
      )}

      {mine.map((c) => {
        const l = lessonById(c.lessonId);
        const done = c.status === "confirmed";
        return (
          <section key={c.lessonId} aria-labelledby={`sub-${c.lessonId}`} className={`enter rounded-xl border p-4 ${done ? "border-success/30 bg-success-soft/50" : "border-warn/40 bg-warn-soft/60"}`}>
            <div className="flex items-center gap-2 text-sm">
              <StateTag state="substitute" text={done ? "מילוי מקום, אישרת" : "שיבוץ חדש"} />
              <span className="text-muted">מההנהלה</span>
            </div>
            <h2 id={`sub-${c.lessonId}`} className="mt-2 text-xl font-bold">שובצת כמחליפה ב{l.subject}, י׳2</h2>
            <p className="mt-0.5">שעה {l.period}, <span className="tnum">{time(l.period)}</span>, {l.room}</p>
            <p className="text-sm text-muted">במקום {TEACHERS[l.teacher].name}. את מכירה את הכיתה ומלמדת {l.subject === "לשון" ? "לשון" : "ספרות"}.</p>
            {done ? (
              <p className="mt-3 font-semibold text-success">✓ אישרת. תודה! ההנהלה והתלמידים מעודכנים.</p>
            ) : (
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => dispatch({ type: "confirm", lessonId: c.lessonId })} className={btn + " flex-1 text-lg"}>אישור</button>
                <button type="button" onClick={() => dispatch({ type: "decline", lessonId: c.lessonId })} className={btnGhost}>לא אוכל</button>
              </div>
            )}
          </section>
        );
      })}

      <section aria-labelledby="s-day" className="rounded-xl border border-line bg-card">
        <h2 id="s-day" className="border-b border-line px-4 py-2.5 font-bold">המערכת שלי היום</h2>
        <ol className="divide-y divide-line">
          {day.map((d) => (
            <li key={d.p + d.text} className={`grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 px-4 py-2.5 ${"sub" in d ? "border-s-4 border-warn bg-warn-soft/50 !ps-3" : ""}`}>
              <PeriodBox p={d.p} />
              <div className="self-center">
                <p className="font-semibold">{d.text}</p>
                <p className="text-sm text-muted">{d.where}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
