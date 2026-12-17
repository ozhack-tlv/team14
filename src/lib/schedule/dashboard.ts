import type { ViewRow } from "./run";

/**
 * What the admin dashboard counts. One definition, used by the numbers AND the list, so they always agree.
 * - open:    lessons with no solution (cancelled in the working version, or affected by an absence with no
 *            working version yet) plus open "I can't substitute" requests.
 * - handled: lessons that changed and have a solution: substitute, moved, or room change (manual edits included).
 * - pending: every change in a DRAFT version (what students will see after publishing). 0 once published.
 */
export type RowKind = { open: boolean; problem: string } | null;

/** Manual edits are saved with this explanation prefix (see edit.ts). */
export const MANUAL_PREFIX = "שינוי ידני";

export function classifyRow(r: Pick<ViewRow, "status" | "teacher" | "originalPeriod" | "period" | "roomChanged"> & { explanation?: string }): RowKind {
  // A cancellation the admin chose is a decision, not an open problem.
  if (r.status === "cancelled")
    return r.explanation?.startsWith(MANUAL_PREFIX) ? { open: false, problem: "בוטל בהחלטת ההנהלה" } : { open: true, problem: "בוטל, אין מחליף" };
  if (r.status === "substitute") return { open: false, problem: `מילוי מקום: ${r.teacher ?? ""}` };
  if (r.status === "moved") return { open: false, problem: `הועבר משעה ${r.originalPeriod} לשעה ${r.period}` };
  if (r.roomChanged) return { open: false, problem: "שינוי חדר" };
  return null;
}

export function dayCounts(input: {
  rows: Parameters<typeof classifyRow>[0][]; affected: number; declines: number; versionStatus: "draft" | "published" | null;
}) {
  const kinds = input.rows.map(classifyRow).filter((k): k is NonNullable<RowKind> => k !== null);
  const open = kinds.filter((k) => k.open).length + input.affected + input.declines;
  const handled = kinds.filter((k) => !k.open).length;
  const pending = input.versionStatus === "draft" ? kinds.length : 0;
  return { open, handled, pending };
}

export function dayState(input: { versionStatus: "draft" | "published" | null; absences: number; open: number; violations: number }) {
  if (!input.versionStatus) return input.absences ? ({ label: "יש היעדרויות שלא טופלו", tone: "warn" } as const) : ({ label: "אין שינויים ליום הזה", tone: "neutral" } as const);
  if (input.versionStatus === "published") return { label: "פורסם", tone: "success" } as const;
  if (input.open === 0 && input.violations === 0) return { label: "מוכן לפרסום", tone: "primary" } as const;
  return { label: "טיוטה", tone: "warn" } as const;
}
