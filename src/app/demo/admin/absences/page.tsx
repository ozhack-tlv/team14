"use client";
import { Badge, Card, Empty, Notice, btn, btnGhostSm, input } from "@/components/ui";
import { formatDate, formatShort, todayIL } from "@/lib/dates";
import { teacherName } from "@/app/demo/_lib/core";
import { DemoLoading, DemoShell, adminNav } from "@/app/demo/_lib/ui";
import { adminReportAbsence, cancelAbsenceAdmin, decideVacation, setSickDays } from "../_actions";
import { GetForm, Submit, useAct, useAdmin, useSP } from "../_parts";
import { defaultAdminDate, pendingLessons } from "@/app/demo/_lib/pending";
import { ApproveAllBar, CleanEmpty, PendingList } from "../_pending";

const REASON: Record<string, string> = { sick: "מחלה", child_sick: "מחלת ילד", reserve: "מילואים", other: "אחר", vacation: "יום בחירה" };

export default function DemoAbsencesPage() {
  const s = useAdmin();
  const sp = useSP();
  const act = useAct();
  if (!s) return <DemoLoading nav={adminNav} wide />;
  const { db, user } = s;

  const dateRaw = sp.str("date");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : defaultAdminDate(db);
  const pending = pendingLessons(db, date);
  const today = todayIL();
  const activeTeachers = db.teachers.filter((t) => t.active).sort((a, b) => a.fullName.localeCompare(b.fullName, "he"));
  const dayAbsences = db.absences.filter((a) => a.date === date && a.status === "active");
  const pendingVac = db.vacations.filter((v) => v.status === "pending").sort((a, b) => a.date.localeCompare(b.date));
  const recentAbs = db.absences.filter((a) => a.status === "active" && a.date >= today).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <DemoShell nav={adminNav} who={user.name} wide>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">היעדרויות וימי בחירה</h1>
            <p className="text-muted">{formatDate(date)}</p>
          </div>
          <GetForm className="flex items-center gap-2">
            <input type="date" name="date" defaultValue={date} className={input + " !w-auto text-sm"} />
            <button className={btnGhostSm}>הצגה</button>
          </GetForm>
        </div>

        {sp.has("added") && <Notice tone="success">ההיעדרות נרשמה.</Notice>}
        {sp.has("vac") && <Notice tone="success">בקשת יום הבחירה עודכנה.</Notice>}
        {sp.has("saved") && <Notice tone="success">מכסת ימי המחלה עודכנה.</Notice>}

        {pending.length > 0 ? (
          <section aria-label="שיעורים שמחכים לאישור" className="flex flex-col gap-3">
            <ApproveAllBar date={date} count={pending.length} />
            <PendingList date={date} />
          </section>
        ) : <CleanEmpty />}

        {pendingVac.length > 0 && (
          <Card className="flex flex-col gap-3 border-warn/40 bg-warn-soft/30">
            <h2 className="text-lg font-bold">בקשות לימי בחירה שמחכות לאישור ({pendingVac.length})</h2>
            <div className="flex flex-col gap-2">
              {pendingVac.map((v) => (
                <div key={v.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-card p-3">
                  <div>
                    <p className="font-semibold">{teacherName(db, v.teacherId)}</p>
                    <p className="text-sm text-muted">{formatDate(v.date)}</p>
                  </div>
                  <div className="flex gap-2">
                    <form action={act(decideVacation)}>
                      <input type="hidden" name="id" value={v.id} /><input type="hidden" name="approve" value="1" />
                      <Submit className={btn}>אישור</Submit>
                    </form>
                    <form action={act(decideVacation)}>
                      <input type="hidden" name="id" value={v.id} /><input type="hidden" name="approve" value="0" />
                      <Submit className={btnGhostSm}>דחייה</Submit>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        <details className="rounded-2xl border border-line bg-card">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">רישום היעדרות למורה (על ידי ההנהלה)</summary>
        <div className="flex flex-col gap-3 border-t border-line p-4">
          <form action={act(adminReportAbsence)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <label className="text-sm text-muted">מורה
              <select name="teacherId" className={input + " mt-1"}>
                {activeTeachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
              </select>
            </label>
            <label className="text-sm text-muted">תאריך
              <input type="date" name="date" defaultValue={date} className={input + " mt-1"} />
            </label>
            <label className="text-sm text-muted">סיבה
              <select name="reason" className={input + " mt-1"}>
                <option value="sick">מחלה</option>
                <option value="child_sick">מחלת ילד</option>
                <option value="reserve">מילואים</option>
                <option value="other">אחר</option>
              </select>
            </label>
            <input type="hidden" name="hours" value="all" />
            <Submit className={btn} pendingText="רושם…">רישום היעדרות</Submit>
          </form>
        </div>
        </details>

        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">היעדרויות ביום {formatShort(date)} ({dayAbsences.length})</h2>
          {dayAbsences.length === 0 ? <Empty>אין היעדרויות ביום הזה.</Empty> : (
            <div className="flex flex-col gap-2">
              {dayAbsences.map((a) => (
                <Card key={a.id} className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">{teacherName(db, a.teacherId)} <Badge tone="warn">{REASON[a.reason] ?? a.reason}</Badge></p>
                    <p className="text-sm text-muted">{a.periodFrom === 0 && a.periodTo >= 10 ? "כל היום" : `שעות ${a.periodFrom}–${a.periodTo}`}{a.note ? ` · ${a.note}` : ""}</p>
                  </div>
                  <form action={act(cancelAbsenceAdmin)}>
                    <input type="hidden" name="id" value={a.id} />
                    <Submit className={btnGhostSm}>ביטול היעדרות</Submit>
                  </form>
                </Card>
              ))}
            </div>
          )}
        </section>

        <details className="rounded-xl border border-line bg-card">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">כל ההיעדרויות הקרובות ({recentAbs.length}) ומכסת ימי מחלה</summary>
          <div className="flex flex-col gap-4 border-t border-line p-4">
            {recentAbs.length > 0 && (
              <div className="flex flex-col gap-1.5 text-sm">
                {recentAbs.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-2 rounded-lg bg-bg px-3 py-2">
                    <span><strong>{teacherName(db, a.teacherId)}</strong> · {formatShort(a.date)} · {REASON[a.reason] ?? a.reason}</span>
                    <form action={act(cancelAbsenceAdmin)}><input type="hidden" name="id" value={a.id} /><Submit className={btnGhostSm}>ביטול</Submit></form>
                  </div>
                ))}
              </div>
            )}
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {activeTeachers.slice(0, 12).map((t) => (
                <form key={t.id} action={act(setSickDays)} className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm">
                  <span className="truncate font-medium">{t.fullName}</span>
                  <div className="flex items-center gap-1.5">
                    <input type="hidden" name="teacherId" value={t.id} />
                    <input type="number" name="days" min={0} max={120} defaultValue={t.sickDaysAllowed} className={input + " !min-h-8 !w-16 !py-0.5 text-sm"} />
                    <Submit className={btnGhostSm}>שמירה</Submit>
                  </div>
                </form>
              ))}
            </div>
          </div>
        </details>
      </div>
    </DemoShell>
  );
}
