"use client";
// A test / assignment / event on the student's timetable or in the "מבחנים קרובים" list: tap it to open
// its details, the study material (חומר למבחן) and the practice exercises / links (תרגולים וקישורים).
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { formatDate } from "@/lib/dates";
import { EVENT_KINDS, eventWhen, type DayEvent } from "@/lib/eventKinds";
import { hasMaterials, unpackDetails } from "@/lib/eventMaterials";

export function EventDetailsButton({ e, className = "", children }: { e: DayEvent; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const c = unpackDetails(e.details);
  const k = EVENT_KINDS[e.kind];
  const study = e.kind === "exam" || e.kind === "assignment";
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        className={`block w-full cursor-pointer rounded-lg text-start transition-colors hover:bg-primary-soft/60 focus-visible:outline-2 focus-visible:outline-primary ${className}`}>
        {children}
        <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-primary">
          {hasMaterials(c) ? "📚 לחומר ולתרגולים" : "לפרטים"} <span aria-hidden>‹</span>
        </span>
      </button>
      <dialog ref={ref} aria-labelledby={titleId} onClose={() => setOpen(false)}
        onClick={(ev) => { if (ev.target === ref.current) setOpen(false); }}
        className="m-auto w-[calc(100%-1.5rem)] max-w-lg rounded-2xl border border-line bg-card p-0 text-fg shadow-2xl backdrop:bg-black/45">
        {open && (
          <div className="flex max-h-[85vh] flex-col">
            <div className="flex items-start gap-3 border-b border-line px-5 py-4">
              <div className="min-w-0 flex-1">
                <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${k.cls}`}><span aria-hidden>{k.icon}</span>{k.text}</span>
                <h2 id={titleId} className="mt-1.5 text-xl font-bold leading-snug">{e.title}</h2>
                <p className="mt-1 text-sm text-muted">
                  {formatDate(e.date)}
                  {eventWhen(e) && <>, <span dir="ltr" className="tnum inline-block">{eventWhen(e)}</span></>}
                  {e.room && <>, {e.room}</>}
                  {e.teacher && <>, {e.teacher}</>}
                </p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="סגירה" className="grid size-10 shrink-0 place-items-center rounded-full text-xl text-muted hover:bg-bg hover:text-fg">✕</button>
            </div>
            <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
              {c.note && (
                <section>
                  <h3 className="mb-1 text-sm font-bold text-muted">פרטים</h3>
                  <p className="whitespace-pre-line">{c.note}</p>
                </section>
              )}
              <section className="rounded-xl border border-line bg-bg p-3.5">
                <h3 className="mb-1.5 font-bold">{study ? "📚 חומר למבחן" : "📚 חומר ונושאים"}</h3>
                {c.material ? <p className="whitespace-pre-line">{c.material}</p> : <p className="text-sm text-muted">{study ? "המורה עוד לא צירף/ה חומר." : "אין פרטים נוספים."}</p>}
              </section>
              <section className="rounded-xl border border-line bg-bg p-3.5">
                <h3 className="mb-1.5 font-bold">✏️ תרגולים וקישורים</h3>
                {c.practice.length ? (
                  <ul className="flex flex-col gap-2">
                    {c.practice.map((p, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span aria-hidden className="mt-0.5 text-primary">•</span>
                        {p.url
                          ? <a href={p.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline underline-offset-2">{p.text} <span aria-hidden>↗</span></a>
                          : <span>{p.text}</span>}
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-muted">עוד לא צורפו תרגולים.</p>}
              </section>
            </div>
            <div className="border-t border-line px-5 py-3">
              <button type="button" onClick={() => setOpen(false)} className="min-h-11 w-full rounded-xl bg-primary px-4 font-bold text-white hover:bg-primary-strong">סגירה</button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
