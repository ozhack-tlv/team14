import type { DayLesson } from "./run";

export type StudentItem = DayLesson & { cancelled: boolean };
export type StudentPeriod = { period: number; items: StudentItem[] };

/**
 * One student's day, built from the published lessons of their class.
 * - A cancelled lesson stays in its ORIGINAL period, marked as cancelled (never silently disappears).
 * - A moved lesson appears in its new period.
 * - Parallel groups: if the student picked groups, a period shows only their group (and whole-class lessons).
 *   This is decided over ALL lessons of the period, cancelled ones included, so a cancelled lesson of the
 *   student's own group does not make the other groups' lessons look like theirs.
 *   If none of the picked groups is in that period, everything is shown.
 */
export function studentDay(lessons: DayLesson[], selected: Set<string>): StudentPeriod[] {
  const byPeriod = new Map<number, StudentItem[]>();
  for (const l of lessons) {
    const cancelled = l.status === "cancelled" || l.period === null;
    const p = cancelled ? l.originalPeriod : l.period!;
    if (p < 1) continue;
    (byPeriod.get(p) ?? byPeriod.set(p, []).get(p)!).push({ ...l, cancelled });
  }
  const out: StudentPeriod[] = [];
  for (const [period, all] of byPeriod) {
    let items = all;
    if (selected.size) {
      const mine = all.filter((l) => l.groupId && selected.has(l.groupId));
      if (mine.length) items = all.filter((l) => mine.includes(l) || l.kind === "whole_class" || !l.groupId);
    }
    // within a period: live lessons first, cancelled after
    items = [...items].sort((a, b) => Number(a.cancelled) - Number(b.cancelled));
    out.push({ period, items });
  }
  return out.sort((a, b) => a.period - b.period);
}

/** First and last period that still has a lesson (cancelled ones do not count). */
export function dayRange(day: StudentPeriod[], externalPeriods: number[] = []) {
  const live = [...day.filter((d) => d.items.some((i) => !i.cancelled)).map((d) => d.period), ...externalPeriods.filter((p) => p >= 1)].sort((a, b) => a - b);
  return live.length ? { first: live[0], last: live[live.length - 1] } : null;
}

type Label = { text: string; tone: "danger" | "warn" | "primary"; state: "cancelled" | "substitute" | "moved" | "room" };

/** Every change on a lesson, so a lesson that got a substitute AND moved shows both. */
export function changeLabels(i: StudentItem, period: number): Label[] {
  if (i.cancelled) return [{ text: "מבוטל", tone: "danger", state: "cancelled" }];
  const out: Label[] = [];
  if (i.status === "substitute") out.push({ text: "מילוי מקום", tone: "warn", state: "substitute" });
  if (period !== i.originalPeriod) out.push({ text: `${period < i.originalPeriod ? "הוקדם" : "נדחה"} משעה ${i.originalPeriod}`, tone: "primary", state: "moved" });
  if (i.roomChanged) out.push({ text: "חדר אחר", tone: "primary", state: "room" });
  return out;
}
export const changeLabel = (i: StudentItem, period: number): Label | null => changeLabels(i, period)[0] ?? null;
