"use client";
import { detailsSummary } from "@/lib/eventMaterials";
import { Card, Empty, Notice, btn, btnGhostSm } from "@/components/ui";
import { formatShort, nextSchoolDay, todayIL, weekdayName } from "@/lib/dates";
import { EVENT_KINDS, eventWhen } from "@/lib/eventKinds";
import { targetText, teacherName } from "@/app/demo/_lib/core";
import { CLASSES, GRADES, ROOMS } from "@/app/demo/_lib/school";
import { DemoLoading, DemoShell, adminNav } from "@/app/demo/_lib/ui";
import { decideEvent, removeEvent } from "../_actions";
import { BELL_LIST, Submit, useAct, useAdmin, useSP } from "../_parts";
import { AddEventForm } from "./AddEventForm";

const NAMES = new Map([...GRADES.map((g) => [g.id, g.name] as const), ...CLASSES.map((c) => [c.id, c.name] as const)]);

export default function DemoEventsPage() {
  const s = useAdmin();
  const sp = useSP();
  const act = useAct();
  if (!s) return <DemoLoading nav={adminNav} wide />;
  const { db, user } = s;

  const today = todayIL();
  const dateRaw = sp.str("date");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : nextSchoolDay();
  const classId = sp.str("class") || undefined;

  const pending = db.events.filter((e) => e.status === "pending" && e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = db.events.filter((e) => e.status === "approved" && e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const teachers = db.teachers.filter((t) => t.active).sort((a, b) => a.fullName.localeCompare(b.fullName, "he")).map((t) => ({ id: t.id, name: t.fullName }));
  const rooms = ROOMS.map((r) => r.name);

  return (
    <DemoShell nav={adminNav} who={user.name} wide>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold">אירועים, מבחנים ושיעורים נוספים</h1>
          <p className="text-muted">אישור בקשות של מורים והוספת אירועים שמופיעים מיד בלוח האישי של התלמידים.</p>
        </div>
        {sp.has("added") && <Notice tone="success">נוסף ומופיע אצל התלמידים.</Notice>}
        {sp.has("approved") && <Notice tone="success">אושר ומופיע אצל התלמידים.</Notice>}
        {sp.has("rejected") && <Notice tone="info">הבקשה נדחתה.</Notice>}
        {sp.has("removed") && <Notice tone="info">האירוע הוסר.</Notice>}

        {pending.length > 0 && (
          <Card className="flex flex-col gap-3 border-warn/40 bg-warn-soft/30">
            <h2 className="text-lg font-bold">בקשות מורים לאישור ({pending.length})</h2>
            <div className="flex flex-col gap-2">
              {pending.map((e) => {
                const k = EVENT_KINDS[e.kind];
                return (
                  <div key={e.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-card p-3">
                    <div>
                      <p className="font-semibold"><span aria-hidden>{k.icon} </span>{e.title} <span className="font-normal text-muted">· {targetText(e.scope, e.targetIds, NAMES)}</span></p>
                      <p className="text-sm text-muted">{weekdayName(e.date)} {formatShort(e.date)}{eventWhen(e) ? ` · ${eventWhen(e)}` : ""} · {teacherName(db, e.teacherId) ?? ""}</p>
                      {e.details && <p className="mt-1 whitespace-pre-line text-sm">{detailsSummary(e.details)}</p>}
                    </div>
                    <div className="flex gap-2">
                      <form action={act(decideEvent)}>
                        <input type="hidden" name="id" value={e.id} /><input type="hidden" name="approve" value="1" />
                        <Submit className={btn}>אישור</Submit>
                      </form>
                      <form action={act(decideEvent)}>
                        <input type="hidden" name="id" value={e.id} /><input type="hidden" name="approve" value="0" />
                        <Submit className={btnGhostSm}>דחייה</Submit>
                      </form>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        <div id="add"><Card>
          <h2 className="mb-3 text-lg font-bold">הוספת אירוע או שיעור נוסף</h2>
          <AddEventForm grades={GRADES} classes={CLASSES} teachers={teachers} rooms={rooms} bells={BELL_LIST} date={date} classId={classId} today={today} />
        </Card></div>

        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">אירועים ומבחנים קרובים ({upcoming.length})</h2>
          {upcoming.length === 0 ? <Empty>אין אירועים קרובים.</Empty> : (
            <div className="overflow-x-auto rounded-xl border border-line bg-card">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line bg-bg text-start text-xs text-muted"><th className="px-4 py-2 text-start">תאריך</th><th className="px-4 py-2 text-start">סוג</th><th className="px-4 py-2 text-start">כותרת</th><th className="px-4 py-2 text-start">למי</th><th className="px-4 py-2 text-start">מורה</th><th className="px-4 py-2" /></tr></thead>
                <tbody className="divide-y divide-line">
                  {upcoming.map((e) => {
                    const k = EVENT_KINDS[e.kind];
                    return (
                      <tr key={e.id}>
                        <td className="whitespace-nowrap px-4 py-2">{weekdayName(e.date)} {formatShort(e.date)}</td>
                        <td className="px-4 py-2"><span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${k.cls}`}>{k.icon} {k.text}</span></td>
                        <td className="px-4 py-2 font-semibold">{e.title}</td>
                        <td className="px-4 py-2 text-muted">{targetText(e.scope, e.targetIds, NAMES)}</td>
                        <td className="px-4 py-2 text-muted">{teacherName(db, e.teacherId) ?? "—"}</td>
                        <td className="px-4 py-2 text-end">
                          <form action={act(removeEvent)}><input type="hidden" name="id" value={e.id} /><Submit className={btnGhostSm}>הסרה</Submit></form>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </DemoShell>
  );
}
