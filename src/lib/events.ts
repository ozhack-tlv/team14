import "server-only";
import { sql } from "./db";
import type { DayEvent, EventKind } from "./eventKinds";

type Row = Record<string, unknown>;

/** Approved extra lessons, events, tests and assignments that reach one class on the given dates. */
export async function classEvents(classId: string, gradeId: string, dates: string[]): Promise<DayEvent[]> {
  if (!dates.length) return [];
  const rows = (await sql`
    select e.id, e.date::text as date, e.kind, e.title, e.details, e.starts, e.ends, e.period, e.room, e.group_id,
           sg.kind as group_kind, t.full_name as teacher
    from school_events e
    left join teachers t on t.id = e.teacher_id left join study_groups sg on sg.id = e.group_id
    where e.status = 'approved' and e.date = any(${dates}::date[])
      and (e.scope = 'school' or (e.scope = 'grades' and ${gradeId} = any(e.target_ids)) or (e.scope = 'classes' and ${classId} = any(e.target_ids)))
    order by e.date, coalesce(e.starts, ''), e.id`) as Row[];
  return rows.map((r) => ({
    id: r.id as number, date: r.date as string, kind: r.kind as EventKind, title: r.title as string, details: r.details as string,
    starts: r.starts as string | null, ends: r.ends as string | null, period: r.period as number | null,
    room: r.room as string, teacher: r.teacher as string | null, groupId: r.group_id as string | null, groupKind: r.group_kind as string | null,
  }));
}

/** Names of the grades / classes an event is for, for the admin lists. */
export function targetText(scope: string, ids: string[], names: Map<string, string>) {
  if (scope === "school") return "כל בית הספר";
  const list = ids.map((id) => names.get(id) ?? id);
  return (scope === "grades" ? "שכבות " : "") + (list.length > 6 ? `${list.slice(0, 6).join(", ")} ועוד ${list.length - 6}` : list.join(", "));
}
