import { connection } from "next/server";
import { Suspense } from "react";
import { Badge, Empty, Notice, PageHeader, Shell, Skeleton, btnGhostSm } from "@/components/ui";
import { requireTeacher } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatDate, nextSchoolDay, todayIL } from "@/lib/dates";
import { teacherNav } from "@/lib/nav";
import { EVENT_KINDS, eventWhen, type EventKind } from "@/lib/eventKinds";
import { cancelTask } from "../task-actions";
import { TaskForm } from "./TaskForm";

export default function TasksPage({ searchParams }: PageProps<"/teacher/tasks">) {
  return (
    <Suspense fallback={<Shell nav={teacherNav}><Skeleton /></Shell>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

type Row = Record<string, unknown>;
const STATUS: Record<string, { tone: "warn" | "success" | "danger"; text: string }> = {
  pending: { tone: "warn", text: "◌ מחכה לאישור" },
  approved: { tone: "success", text: "✓ אושר, התלמידים רואים" },
  rejected: { tone: "danger", text: "✕ לא אושר" },
};

async function Content({ searchParams }: { searchParams: PageProps<"/teacher/tasks">["searchParams"] }) {
  await connection();
  const user = await requireTeacher();
  const sp = await searchParams;
  const uid = user.teacherId;
  const today = todayIL();
  const [groups, lessons, bells, mine] = await Promise.all([
    sql`select g.id, coalesce(s.name, g.name) as subject,
               (select string_agg(c.name, ', ' order by c.class_number) from study_group_classes sc join classes c on c.id = sc.class_id where sc.group_id = g.id) as classes
        from study_groups g left join subjects s on s.id = g.subject_id
        where g.teacher_id = ${uid} or exists (select 1 from lessons l where l.group_id = g.id and l.teacher_id = ${uid} and l.is_active)
        order by 2, 3`,
    sql`select group_id, day, period from lessons where teacher_id = ${uid} and is_active and group_id is not null`,
    sql`select period, starts from bell_times order by period`,
    sql`select e.id, e.kind, e.title, e.details, e.date::text as date, e.starts, e.ends, e.period, e.status, e.admin_note,
               (select string_agg(c.name, ', ' order by c.class_number) from classes c where c.id = any(e.target_ids)) as classes
        from school_events e where e.requested_by = ${uid} and e.status <> 'cancelled' and e.date >= ${today}::date
        order by e.date, e.period nulls first`,
  ]);

  return (
    <Shell nav={teacherNav} who={user.name} switchTo={user.isAdmin ? { href: "/admin", label: "ניהול בית הספר" } : undefined}>
      <div className="flex flex-col gap-5">
        <PageHeader title="מבחנים ומטלות" sub="מוסיפים מבחן, עבודה להגשה או משהו אחר. ההנהלה מאשרת, ואז זה מופיע אצל התלמידים." />
        {sp.sent === "1" && <Notice tone="success">נשלח להנהלה. אחרי האישור תקבל/י עדכון, וזה יופיע אצל התלמידים.</Notice>}
        {sp.removed === "1" && <Notice tone="success">הבקשה בוטלה.</Notice>}

        <section aria-labelledby="new-h" className="rounded-xl border border-line bg-card p-4">
          <h2 id="new-h" className="sr-only">בקשה חדשה</h2>
          <TaskForm
            groups={(groups as Row[]).map((g) => ({ id: g.id as string, subject: g.subject as string, classes: (g.classes as string) ?? "" }))}
            lessons={(lessons as Row[]).map((l) => ({ groupId: l.group_id as string, day: l.day as number, period: l.period as number }))}
            bells={(bells as Row[]).map((b) => ({ period: b.period as number, starts: b.starts as string }))}
            today={today} defaultDate={nextSchoolDay()}
          />
        </section>

        <section aria-labelledby="mine-h" className="overflow-hidden rounded-xl border border-line bg-card">
          <h2 id="mine-h" className="border-b border-line px-4 py-3 text-lg font-bold">הבקשות שלי</h2>
          {(mine as Row[]).length === 0 ? <div className="p-4"><Empty>עוד לא שלחת בקשות.</Empty></div> : (
            <ul className="divide-y divide-line">
              {(mine as Row[]).map((e) => {
                const k = EVENT_KINDS[e.kind as EventKind];
                const st = STATUS[e.status as string];
                const when = eventWhen({ starts: e.starts as string | null, ends: e.ends as string | null, period: e.period as number | null });
                return (
                  <li key={e.id as number} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${k.cls}`}><span aria-hidden>{k.icon}</span>{k.text}</span>
                        <strong>{e.title as string}</strong>
                        {st && <Badge tone={st.tone}>{st.text}</Badge>}
                      </p>
                      <p className="mt-0.5 text-sm text-muted">{formatDate(e.date as string)}{when ? `, ${when}` : ""} · {e.classes as string}</p>
                      {e.admin_note ? <p className="text-sm">ההנהלה: {e.admin_note as string}</p> : null}
                    </div>
                    {e.status !== "rejected" && (
                      <form action={cancelTask}>
                        <input type="hidden" name="id" value={e.id as number} />
                        <button className={btnGhostSm}>ביטול</button>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </Shell>
  );
}
