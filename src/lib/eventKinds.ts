// Kinds of extra items on the timetable (see db/008_school_events.sql). Pure data: safe for client components.
// Each kind has an icon and a word, like the lesson states, so it never depends on colour alone.
export const EVENT_KINDS = {
  exam: { icon: "✎", text: "מבחן", cls: "bg-primary text-white" },
  assignment: { icon: "⚑", text: "הגשת עבודה", cls: "bg-primary-soft text-primary-strong" },
  other: { icon: "•", text: "משימה", cls: "bg-line/60 text-fg" },
  lesson: { icon: "+", text: "שיעור נוסף", cls: "bg-success-soft text-success" },
  event: { icon: "★", text: "אירוע", cls: "bg-success-soft text-success" },
} as const;
export type EventKind = keyof typeof EVENT_KINDS;
export const TEACHER_KINDS = ["exam", "assignment", "other"] as const;
export const ADMIN_KINDS = ["lesson", "event"] as const;

export type DayEvent = {
  id: number; date: string; kind: EventKind; title: string; details: string;
  starts: string | null; ends: string | null; period: number | null;
  room: string; teacher: string | null; groupId: string | null; groupKind: string | null;
};

export const isTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/** A student who picked their groups does not see another group's test. Without a choice, everything shows. */
export function visibleTo(events: DayEvent[], selected: Set<string>) {
  return events.filter((e) => !selected.size || !e.groupId || e.groupKind === "whole_class" || selected.has(e.groupId));
}

export function eventWhen(e: Pick<DayEvent, "starts" | "ends" | "period">) {
  if (e.starts && e.ends) return `${e.starts}–${e.ends}`;
  if (e.starts) return `מ־${e.starts}`;
  if (e.period !== null) return `שעה ${e.period}`;
  return "";
}
