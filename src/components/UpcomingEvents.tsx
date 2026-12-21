// The student's "שבועיים קדימה" list: every important test, assignment and event in the next 14 days.
// Items that come from the timetable's events can be tapped to open their material and practice.
import { Empty } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { EVENT_KINDS, eventWhen, type DayEvent, type EventKind } from "@/lib/eventKinds";
import { detailsSummary } from "@/lib/eventMaterials";
import { EventDetailsButton } from "@/components/EventDetails";

export type UpcomingItem = { date: string; kind: EventKind; text: string; event?: DayEvent };

export function UpcomingEvents({ items }: { items: UpcomingItem[] }) {
  if (!items.length) return <Empty>אין מבחנים, הגשות או אירועים בשבועיים הקרובים.</Empty>;
  const dates = [...new Set(items.map((i) => i.date))];
  return (
    <section aria-labelledby="ev-h" className="overflow-hidden rounded-xl border border-line bg-card">
      <h2 id="ev-h" className="border-b border-line px-4 py-3 text-lg font-bold">שבועיים קדימה — אירועים חשובים</h2>
      <p className="border-b border-line bg-bg px-4 py-2 text-sm text-muted">כל המבחנים, ההגשות והאירועים של הכיתה ב־14 הימים הקרובים. לוחצים על פריט כדי לראות את החומר והתרגולים.</p>
      {dates.map((d) => (
        <section key={d} className="border-b border-line px-4 py-2.5 last:border-0">
          <h3 className="text-sm font-bold text-primary">{formatDate(d)}</h3>
          <ul className="mt-1 flex flex-col gap-1.5">
            {items.filter((i) => i.date === d).map((i, k) => {
              const badge = <span className={`mt-0.5 inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${EVENT_KINDS[i.kind].cls}`}><span aria-hidden>{EVENT_KINDS[i.kind].icon}</span>{EVENT_KINDS[i.kind].text}</span>;
              if (i.event) {
                const e = i.event;
                const meta = [eventWhen(e), e.room].filter(Boolean).join(", ");
                const summary = detailsSummary(e.details);
                return (
                  <li key={k}>
                    <EventDetailsButton e={e} className="px-1.5 py-1">
                      <span className="flex items-start gap-2">
                        {badge}
                        <span className="min-w-0">
                          <span className="font-semibold">{e.title}</span>
                          {meta && <span className="text-sm text-muted">, {meta}</span>}
                          {summary && <span className="block text-sm text-muted">{summary}</span>}
                        </span>
                      </span>
                    </EventDetailsButton>
                  </li>
                );
              }
              return (
                <li key={k} className="flex items-start gap-2 px-1.5 py-1">
                  {badge}
                  <span>{i.text.replace(/^\d{1,2}\.\d{1,2}\.\d{4},\s*/, "").replace(/\s*\*$/, "")}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </section>
  );
}
