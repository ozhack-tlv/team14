import Link from "next/link";
import { Empty, StateTag } from "@/components/ui";
import { formatShort, weekdayName } from "@/lib/dates";
import type { DayLesson } from "@/lib/schedule/run";
import { changeLabels, dayRange, studentDay, type StudentItem } from "@/lib/schedule/studentView";
import { EVENT_KINDS, eventWhen, visibleTo, type DayEvent } from "@/lib/eventKinds";
import { EventDetailsButton } from "@/components/EventDetails";
import { detailsSummary } from "@/lib/eventMaterials";

// The student timetable: a day as a readable list, a week as a grid (wide) or per-day lists (phones).
// Pure rendering, no data access, so it can be reused and checked with sample data.
type Row = Record<string, unknown>;
export type Time = Map<number, Row>;
const hhmm = (time: Time, p: number, k: "starts" | "ends") => (time.get(p)?.[k] as string | undefined)?.slice(0, 5) ?? "";

export function DayView({ date, lessons, external, time, selected, published, events = [] }: {
  date: string; lessons: DayLesson[]; external: { period: number; subject: string }[]; time: Time; selected: Set<string>; published: string | null;
  events?: DayEvent[];
}) {
  const day = studentDay(lessons, selected);
  const mine = visibleTo(events, selected);
  const allDay = mine.filter((e) => !e.starts && e.period === null);
  const timed = mine.filter((e) => e.starts && e.period === null);
  const inPeriod = mine.filter((e) => e.period !== null);
  const extPeriods = external.map((e) => e.period);
  const periods = [...new Set([...day.map((d) => d.period), ...extPeriods, ...inPeriod.map((e) => e.period!)])].filter((p) => p >= 1).sort((a, b) => a - b);
  const range = dayRange(day, extPeriods);
  const items = day.flatMap((d) => d.items.map((i) => ({ i, p: d.period })));
  const changes = items.filter(({ i, p }) => changeLabels(i, p).length > 0).length;
  const cancelled = items.filter(({ i }) => i.cancelled);
  // Periods and timed events in one list, ordered by start time (an event can sit between two periods).
  const rows = [
    ...periods.map((p) => ({ at: hhmm(time, p, "starts") || String(p).padStart(2, "0"), p, e: null as DayEvent | null })),
    ...timed.map((e) => ({ at: e.starts!, p: 0, e })),
  ].sort((a, b) => a.at.localeCompare(b.at) || Number(!!a.e) - Number(!!b.e));

  return (
    <section aria-labelledby={`h-${date}`} className="overflow-hidden rounded-xl border border-line bg-card">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-3">
        <div>
          <h2 id={`h-${date}`} className="text-lg font-bold">{weekdayName(date)}, <span className="tnum">{formatShort(date)}</span></h2>
          <p className="text-xs text-muted">{published ? `מערכת מעודכנת, פורסמה ${published}` : "המערכת הקבועה"}</p>
        </div>
        {range && (
          <dl className="flex gap-4 text-sm">
            <div><dt className="text-xs text-muted">מתחילים</dt><dd dir="ltr" className="tnum text-end text-lg font-bold">{hhmm(time, range.first, "starts")}</dd></div>
            <div><dt className="text-xs text-muted">מסיימים</dt><dd dir="ltr" className="tnum text-end text-lg font-bold">{hhmm(time, range.last, "ends")}</dd></div>
            <div><dt className="text-xs text-muted">שינויים</dt><dd className={`tnum text-lg font-bold ${changes ? "text-primary" : ""}`}>{changes}</dd></div>
          </dl>
        )}
      </div>
      {cancelled.length > 0 && (
        <p className="cancelled flex items-start gap-2 border-b border-danger/25 px-4 py-2.5 font-semibold text-danger">
          <span aria-hidden className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-danger text-xs text-white">✕</span>
          <span>{cancelled.length === 1 ? "שיעור מבוטל" : `${cancelled.length} שיעורים מבוטלים`}: {cancelled.map(({ i, p }) => `שעה ${p}, ${i.subject}`).join(" · ")}</span>
        </p>
      )}
      {allDay.length > 0 && (
        <ul className="flex flex-col gap-1.5 border-b border-line bg-primary-soft/50 px-4 py-2.5">
          {allDay.map((e) => <li key={e.id}><EventLine e={e} /></li>)}
        </ul>
      )}
      {rows.length === 0 ? <div className="p-4"><Empty>אין שיעורים ביום הזה.</Empty></div> : (
        <ol className="divide-y divide-line">
          {rows.map(({ p, e }) => {
            if (e) return (
              <li key={`ev${e.id}`} className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 bg-success-soft/50 px-4 py-2.5">
                <div className="flex flex-col items-center">
                  <span aria-hidden className="grid size-8 place-items-center rounded-md bg-success text-sm font-bold text-white">{EVENT_KINDS[e.kind].icon}</span>
                  <span dir="ltr" className="tnum mt-0.5 text-[11px] leading-tight text-muted">{e.starts}</span>
                </div>
                <div className="self-center"><EventLine e={e} /></div>
              </li>
            );
            const here = day.find((d) => d.period === p)?.items ?? [];
            const ext = external.filter((x) => x.period === p);
            const evs = inPeriod.filter((x) => x.period === p);
            const allCancelled = here.length > 0 && here.every((i) => i.cancelled) && ext.length === 0 && evs.length === 0;
            const changed = here.some((i) => changeLabels(i, p).length > 0);
            const show = here.length > 3 ? here.slice(0, 2) : here;
            return (
              <li key={p} className={`grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 px-4 py-2.5 ${allCancelled ? "cancelled !ps-3" : ""} ${changed && !allCancelled ? "bg-primary-soft/40" : ""}`}>
                <div className="flex flex-col items-center">
                  <span className={`grid size-8 place-items-center rounded-md text-sm font-bold ${allCancelled ? "bg-danger text-white" : "bg-primary-soft text-primary-strong"}`}>{p}</span>
                  <span dir="ltr" className="tnum mt-0.5 text-[11px] leading-tight text-muted">{hhmm(time, p, "starts")}</span>
                </div>
                <div className="flex min-w-0 flex-col gap-1.5 self-center">
                  {evs.map((x) => <EventLine key={`ev${x.id}`} e={x} inLesson />)}
                  {show.map((l, i) => <LessonLine key={i} l={l} p={p} />)}
                  {here.length > 3 && (
                    <details className="text-sm">
                      <summary className="font-medium text-primary underline-offset-2 hover:underline">עוד {here.length - 2} קבוצות מקבילות</summary>
                      <div className="mt-1.5 flex flex-col gap-1.5">{here.slice(2).map((l, i) => <LessonLine key={i} l={l} p={p} />)}</div>
                    </details>
                  )}
                  {ext.map((x, i) => <p key={`x${i}`} className="text-sm text-muted">{x.subject}, מחוץ למערכת (חמד״ע)</p>)}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** A test, assignment, extra lesson or event: its kind as icon + word, then what and where. */
function EventLine({ e, inLesson }: { e: DayEvent; inLesson?: boolean }) {
  const k = EVENT_KINDS[e.kind];
  const when = e.period === null ? eventWhen(e) : "";
  const meta = [e.room, e.teacher].filter(Boolean).join(", ");
  const summary = detailsSummary(e.details);
  return (
    <EventDetailsButton e={e} className="px-1 py-0.5">
      <span className={`flex flex-wrap items-center gap-x-2 gap-y-1 ${inLesson ? "rounded-md bg-primary-soft/70 px-2 py-1" : ""}`}>
        <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${k.cls}`}><span aria-hidden>{k.icon}</span>{k.text}</span>
        <span className="font-semibold">{e.title}</span>
        {(when || meta || summary) && (
          <span className="basis-full text-sm text-muted">
            {when && <span dir="ltr" className="tnum inline-block">{when}</span>}
            {meta && <span>{when ? ", " : ""}{meta}</span>}
            {summary && <span className="text-fg">{when || meta ? " · " : ""}{summary}</span>}
          </span>
        )}
      </span>
    </EventDetailsButton>
  );
}

function LessonLine({ l, p }: { l: StudentItem; p: number }) {
  const labels = changeLabels(l, p);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className={`font-semibold ${l.cancelled ? "text-danger line-through decoration-1" : ""}`}>{l.subject}</span>
      {labels.map((label) => <StateTag key={label.text} state={label.state} text={label.text} />)}
      {l.cancelled ? <span className="basis-full text-sm font-medium text-danger">השיעור לא מתקיים</span> : (
        <span className="basis-full text-sm text-muted">
          {[l.teacher, l.room && (l.roomChanged ? `חדר חדש: ${l.room}` : l.room)].filter(Boolean).join(", ")}
          {l.note && <span className="text-fg"> ({l.note})</span>}
        </span>
      )}
    </div>
  );
}

export type WeekDay = { date: string; lessons: DayLesson[]; external: { period: number; subject: string }[]; events?: DayEvent[] };
type CellItem = { t: string; changed: boolean; cancelled: boolean };

export function WeekView({ days, names, selected, time, weekDates, base = "/student" }: { days: WeekDay[]; names: string[]; selected: Set<string>; time: Time; weekDates: string[]; base?: string }) {
  const views = new Map(days.map((d) => [d.date, studentDay(d.lessons, selected)]));
  const cell = (d: WeekDay, p: number): CellItem[] => {
    const items = views.get(d.date)!.find((x) => x.period === p)?.items ?? [];
    const all = [
      ...items.map((l) => ({ t: l.subject, changed: !l.cancelled && changeLabels(l, p).length > 0, cancelled: l.cancelled })),
      ...d.external.filter((e) => e.period === p).map((e) => ({ t: e.subject, changed: false, cancelled: false })),
    ];
    return all.filter((v, i) => all.findIndex((w) => w.t === v.t && w.cancelled === v.cancelled) === i);
  };
  const periods = [...new Set(days.flatMap((d) => [...views.get(d.date)!.map((x) => x.period), ...d.external.map((e) => e.period)]))].filter((p) => p >= 1).sort((a, b) => a - b);
  const evs = new Map(days.map((d) => [d.date, visibleTo(d.events ?? [], selected)]));
  const anyEvents = [...evs.values()].some((l) => l.length);
  return (
    <>
      <h2 className="sr-only">השבוע {formatShort(weekDates[0])} עד {formatShort(weekDates[5])}</h2>
      {/* Wide screens: a real grid */}
      <div className="relative hidden overflow-hidden rounded-xl border border-line bg-card md:block">
        <table className="w-full table-fixed border-collapse text-sm">
          <caption className="sr-only">מערכת שבועית</caption>
          <thead className="bg-bg">
            <tr>
              <th scope="col" className="w-14 py-2 text-xs font-semibold text-muted">שעה</th>
              {days.map((d, i) => <th key={d.date} scope="col" className="py-2 font-bold"><Link href={`${base}?day=${d.date}`} className="hover:text-primary">{names[i]} <span className="tnum text-xs font-normal text-muted">{d.date.slice(8, 10)}.{d.date.slice(5, 7)}</span></Link></th>)}
            </tr>
          </thead>
          <tbody>
            {anyEvents && (
              <tr className="border-t border-line bg-primary-soft/40">
                <th scope="row" className="py-1.5 align-top text-xs font-semibold text-muted">מיוחד</th>
                {days.map((d) => <td key={d.date} className="border-s border-line px-1.5 py-1.5 align-top">{evs.get(d.date)!.map((e) => <EventChip key={e.id} e={e} />)}</td>)}
              </tr>
            )}
            {periods.map((p) => (
              <tr key={p} className="border-t border-line">
                <th scope="row" className="py-1.5 align-top"><span className="block font-bold">{p}</span><span dir="ltr" className="tnum block text-[11px] font-normal text-muted">{hhmm(time, p, "starts")}</span></th>
                {days.map((d) => <td key={d.date} className="border-s border-line px-1.5 py-1.5 align-top"><CellList items={cell(d, p)} /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Phones: each day as a short readable list, never a squeezed table */}
      <div className="flex flex-col gap-2 md:hidden">
        {days.map((d, i) => {
          const ps = periods.filter((p) => cell(d, p).length);
          return (
            <section key={d.date} aria-label={`${weekdayName(d.date)} ${formatShort(d.date)}`} className="overflow-hidden rounded-xl border border-line bg-card">
              <Link href={`${base}?day=${d.date}`} className="flex items-center justify-between border-b border-line bg-bg px-3 py-2 font-bold hover:text-primary">
                <span>יום {names[i]} <span className="tnum text-sm font-normal text-muted">{formatShort(d.date)}</span></span>
                <span dir={ps.length ? "ltr" : undefined} className="tnum text-xs font-normal text-muted">{ps.length ? `${hhmm(time, ps[0], "starts")}–${hhmm(time, ps[ps.length - 1], "ends")}` : "אין שיעורים"}</span>
              </Link>
              <ol className="divide-y divide-line text-sm">
                {evs.get(d.date)!.length > 0 && <li className="flex flex-col gap-1 bg-primary-soft/40 px-3 py-1.5">{evs.get(d.date)!.map((e) => <EventChip key={e.id} e={e} />)}</li>}
                {ps.map((p) => (
                  <li key={p} className="flex gap-3 px-3 py-1.5">
                    <span className="w-4 shrink-0 font-bold text-muted">{p}</span>
                    <div className="min-w-0 flex-1"><CellList items={cell(d, p)} /></div>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>
    </>
  );
}

function EventChip({ e }: { e: DayEvent }) {
  const k = EVENT_KINDS[e.kind];
  return (
    <EventDetailsButton e={e}>
      <span className="block py-0.5 leading-tight">
        <span className={`me-1 inline-flex items-center gap-0.5 whitespace-nowrap rounded px-1 text-[11px] font-semibold ${k.cls}`}><span aria-hidden>{k.icon}</span>{k.text}</span>
        <span className="font-semibold">{e.title}</span> <span dir="ltr" className="tnum inline-block text-xs text-muted">{eventWhen(e)}</span>
      </span>
    </EventDetailsButton>
  );
}

function CellList({ items }: { items: CellItem[] }) {
  const show = items.length > 2 ? items.slice(0, 1) : items;
  return (
    <>
      {show.map((x, i) => <CellItemView key={i} x={x} />)}
      {items.length > 2 && (
        <details>
          <summary className="text-xs font-medium text-primary hover:underline">+{items.length - 1} מקבילים</summary>
          {items.slice(1).map((x, i) => <CellItemView key={i} x={x} />)}
        </details>
      )}
    </>
  );
}

function CellItemView({ x }: { x: CellItem }) {
  if (x.cancelled) return <div className="cancelled rounded px-1 py-0.5 text-danger"><span className="font-semibold line-through decoration-1">{x.t}</span> <span className="whitespace-nowrap rounded bg-danger px-1 text-xs font-bold text-white">✕ מבוטל</span></div>;
  if (x.changed) return <div className="rounded bg-primary-soft px-1 py-0.5 font-semibold text-primary-strong">{x.t} <span aria-hidden className="text-xs">●</span><span className="sr-only">(שונה)</span></div>;
  return <div className="px-1 py-0.5">{x.t}</div>;
}

