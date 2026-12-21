import { connection } from "next/server";
import { detailsSummary } from "@/lib/eventMaterials";
import { Suspense } from "react";
import { Empty, Notice, PageHeader, Shell, Skeleton, btnDangerSm, btnGhostSm, btnSm, input } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatDate, isSchoolDay, nextSchoolDay, todayIL } from "@/lib/dates";
import { adminNav, teacherSwitch } from "@/lib/nav";
import { targetText } from "@/lib/events";
import { EVENT_KINDS, eventWhen, type EventKind } from "@/lib/eventKinds";
import { decideEvent, removeEvent } from "../event-actions";
import { AddEventForm } from "./AddEventForm";

export default function EventsPage({ searchParams }: PageProps<"/admin/events">) {
  return (
    <Suspense fallback={<Shell nav={adminNav}><Skeleton /></Shell>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

type Row = Record<string, unknown>;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const when = (e: Row) => eventWhen({ starts: e.starts as string | null, ends: e.ends as string | null, period: e.period as number | null });

async function Content({ searchParams }: { searchParams: PageProps<"/admin/events">["searchParams"] }) {
  await connection();
  const user = await requireAdmin();
  const sp = await searchParams;
  const today = todayIL();
  const asked = str(sp.date);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked >= today && isSchoolDay(asked) ? asked : nextSchoolDay();
  const [grades, classes, teachers, rooms, bells, list] = await Promise.all([
    sql`select id, name from grades order by grade_order`,
    sql`select id, name, grade_id from classes order by class_number`,
    sql`select id, full_name as name from teachers where active order by full_name`,
    sql`select name from rooms order by name`,
    sql`select period, starts, ends from bell_times order by period`,
    sql`select e.id, e.kind, e.title, e.details, e.date::text as date, e.starts, e.ends, e.period, e.scope, e.target_ids, e.room, e.status,
               t.full_name as teacher, rq.full_name as requester, g.name as group_name
        from school_events e left join teachers t on t.id = e.teacher_id left join teachers rq on rq.id = e.requested_by
        left join study_groups g on g.id = e.group_id
        where e.status in ('pending', 'approved') and e.date >= ${today}::date
        order by e.date, coalesce(e.starts, ''), e.period nulls first, e.id`,
  ]);
  const names = new Map([...(grades as Row[]), ...(classes as Row[])].map((r) => [r.id as string, r.name as string]));
  const pending = (list as Row[]).filter((e) => e.status === "pending");
  const upcoming = (list as Row[]).filter((e) => e.status === "approved");
  const dates = [...new Set(upcoming.map((e) => e.date as string))];
  const classId = str(sp.class);

  return (
    <Shell nav={adminNav} who={user.name} switchTo={teacherSwitch(user)}>
      <div className="flex flex-col gap-5">
        <PageHeader title="שיעורים, אירועים ומבחנים" sub="מוסיפים שיעור או אירוע בכל שעה, ומאשרים מבחנים ומטלות שמורים ביקשו." />
        {typeof sp.msg === "string" && <Notice tone="success">{sp.msg}</Notice>}
        {typeof sp.err === "string" && <Notice tone="danger">{sp.err}</Notice>}

        {pending.length > 0 && (
          <section aria-labelledby="pend-h" className="rounded-xl border-2 border-warn/40 bg-warn-soft p-4">
            <h2 id="pend-h" className="text-lg font-bold text-warn">מחכים לאישור שלך ({pending.length})</h2>
            <p className="text-sm text-warn/90">מורים ביקשו להוסיף. אחרי אישור זה מופיע אצל התלמידים.</p>
            <ul className="mt-3 flex flex-col gap-2">
              {pending.map((e) => (
                <li key={e.id as number} className="rounded-xl bg-card p-3">
                  <div className="flex flex-wrap items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2"><Kind k={e.kind as EventKind} /><strong>{e.title as string}</strong></p>
                      <p className="mt-0.5 text-sm text-muted">
                        {formatDate(e.date as string)}{when(e) ? `, ${when(e)}` : ""} · {targetText(e.scope as string, e.target_ids as string[], names)} · ביקש/ה: {e.requester as string}
                      </p>
                      {e.details ? <p className="mt-1 whitespace-pre-line text-sm">{detailsSummary(e.details as string)}</p> : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <form action={decideEvent}>
                        <input type="hidden" name="id" value={e.id as number} /><input type="hidden" name="approve" value="1" />
                        <button className={btnSm}>אישור</button>
                      </form>
                      <details className="relative">
                        <summary className={btnGhostSm + " list-none [&::-webkit-details-marker]:hidden"}>לא לאשר</summary>
                        <form action={decideEvent} className="absolute end-0 z-10 mt-1 flex w-64 flex-col gap-2 rounded-lg border border-line bg-card p-3 shadow-lg">
                          <input type="hidden" name="id" value={e.id as number} /><input type="hidden" name="approve" value="0" />
                          <label className="text-sm text-muted">למה? (המורה יראה את זה)
                            <input name="note" maxLength={200} placeholder="למשל: יש כבר מבחן באותו יום" className={input + " !min-h-9 text-sm"} />
                          </label>
                          <button className={btnDangerSm}>שליחה</button>
                        </form>
                      </details>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section id="add" aria-labelledby="add-h" className="rounded-xl border border-line bg-card p-4">
          <h2 id="add-h" className="mb-3 text-lg font-bold">הוספת שיעור או אירוע</h2>
          <AddEventForm
            grades={(grades as Row[]).map((g) => ({ id: g.id as string, name: g.name as string }))}
            classes={(classes as Row[]).map((c) => ({ id: c.id as string, name: c.name as string, gradeId: c.grade_id as string }))}
            teachers={(teachers as Row[]).map((t) => ({ id: t.id as string, name: t.name as string }))}
            rooms={(rooms as Row[]).map((r) => r.name as string)}
            bells={(bells as Row[]).map((b) => ({ period: b.period as number, starts: b.starts as string, ends: b.ends as string }))}
            date={date} classId={classId || undefined} today={today}
          />
        </section>

        <section aria-labelledby="up-h" className="overflow-hidden rounded-xl border border-line bg-card">
          <h2 id="up-h" className="border-b border-line px-4 py-3 text-lg font-bold">מה שנוסף לימים הקרובים</h2>
          {dates.length === 0 ? <div className="p-4"><Empty>עוד לא נוספו שיעורים, אירועים או מבחנים.</Empty></div> : dates.map((d) => (
            <section key={d} className="border-b border-line px-4 py-2.5 last:border-0">
              <h3 className="text-sm font-bold text-primary">{formatDate(d)}</h3>
              <ul className="mt-1 flex flex-col divide-y divide-line">
                {upcoming.filter((e) => e.date === d).map((e) => (
                  <li key={e.id as number} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2"><Kind k={e.kind as EventKind} /><strong>{e.title as string}</strong>
                        <span dir={when(e) ? "ltr" : undefined} className="tnum inline-block text-sm text-muted">{when(e) || "כל היום"}</span></p>
                      <p className="text-sm text-muted">
                        {[targetText(e.scope as string, e.target_ids as string[], names), e.room, e.teacher, e.requester && `ביקש/ה: ${e.requester}`].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <form action={removeEvent}>
                      <input type="hidden" name="id" value={e.id as number} />
                      <button className={btnDangerSm} aria-label={`הסרה: ${e.title as string}, ${formatDate(d)}`}>הסרה</button>
                    </form>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </section>
      </div>
    </Shell>
  );
}

function Kind({ k }: { k: EventKind }) {
  const x = EVENT_KINDS[k];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${x.cls}`}><span aria-hidden>{x.icon}</span>{x.text}</span>;
}
