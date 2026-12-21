"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Badge, Card, Empty, btn, btnGhost, input } from "@/components/ui";
import { currentOrNextSchoolDay, formatDate, nextSchoolDay, todayIL } from "@/lib/dates";
import { DECLINE_REASONS } from "@/lib/substitution";
import { mutate } from "@/app/demo/_lib/store";
import { DemoLoading, DemoShell, teacherNav, useDemoTeacher, useGuide } from "@/app/demo/_lib/ui";
import { cancelAbsence, declineSubstitution, returnFromReserve } from "./_actions";
import { balance, myAbsences, myDay, myDivisions, mySubs, unreadCount } from "./_data";

const enterAdmin = () => mutate((d) => { d.me.admin = true; });

const REASON: Record<string, string> = { sick: "מחלה", child_sick: "מחלת ילד", reserve: "מילואים", other: "אחר", vacation: "יום בחירה" };

/** The real teacher home (src/app/teacher/page.tsx) on the demo school. */
export default function TeacherHome() {
  const s = useDemoTeacher();
  const sp = useSearchParams();
  const router = useRouter();
  const guide = useGuide();
  if (!s) return <DemoLoading nav={teacherNav} />;
  const { db, user } = s;
  const uid = user.teacherId;
  const date = currentOrNextSchoolDay();
  const subs = mySubs(db, uid);
  const lessons = myDay(db, uid, date);
  const absences = myAbsences(db, uid);
  const unread = unreadCount(db, uid);
  const bal = balance(db, uid);
  const sickLeft = bal.allowed - bal.sickUsed;
  const divs = myDivisions(uid);
  const declineErr = sp.get("declineErr");
  const submit = (action: (fd: FormData) => string) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    router.push(action(new FormData(e.currentTarget)));
  };

  return (
    <DemoShell nav={teacherNav} who={user.name}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">שלום, {user.name}</h1>
            <p className="mt-1 text-muted">
              {formatDate(date)}
              {divs.map((d) => <span key={d} className="ms-2"><Badge tone={d === "middle" ? "warn" : "primary"}>{d === "middle" ? "חטיבת ביניים" : "חטיבה עליונה"}</Badge></span>)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/demo/teacher/tasks" className={btnGhost + " px-5 py-3.5 text-lg"}>הוספת מבחן או מטלה</Link>
            <Link href="/demo/teacher/absence" className={btn + " px-8 py-3.5 text-lg"}>דיווח על היעדרות</Link>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line">
          <div className="bg-card px-4 py-3">
            <dt className="text-sm text-muted">ימי מחלה שנותרו השנה</dt>
            {bal.allowed > 0 ? (
              <dd><span className={`tnum text-2xl font-bold ${sickLeft < 0 ? "text-danger" : sickLeft <= 2 ? "text-warn" : ""}`}>{sickLeft}</span>
                <span className="text-sm text-muted"> מתוך {bal.allowed} (נוצלו {bal.sickUsed})</span></dd>
            ) : <dd className="text-sm text-muted">המנהלת עוד לא הזינה את המכסה. נוצלו {bal.sickUsed}.</dd>}
          </div>
          <div className="bg-card px-4 py-3">
            <dt className="text-sm text-muted">ימי בחירה שנותרו</dt>
            <dd><span className="tnum text-2xl font-bold">{Math.max(0, 2 - bal.vacUsed)}</span><span className="text-sm text-muted"> מתוך 2</span></dd>
          </div>
        </dl>

        {sp.get("denied") && <p className="rounded-xl bg-danger-soft p-4 font-medium text-danger">אין לך הרשאה לאזור ההנהלה.</p>}
        {(sp.get("reported") === "1" || sp.get("reported") === "late") && guide?.kind !== "reported" && (
          <div role="status" className="enter flex flex-col gap-3 rounded-2xl border border-success/25 bg-success-soft p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-semibold text-success">{sp.get("reported") === "late" ? "הדיווח התקבל (דיווח מאוחר). " : "הדיווח נשלח! "}ההנהלה כבר רואה את ההמלצה של המערכת למחליף.</p>
            <Link href="/demo/admin" onClick={() => enterAdmin()} className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-primary px-4 font-bold text-white hover:bg-primary-strong">עבור להנהלה לראות את השיבוץ קופץ ←</Link>
          </div>
        )}
        {sp.get("returned") === "1" && <p role="status" className="rounded-xl bg-success-soft p-4 font-medium text-success">החזרה עודכנה. ימי המילואים שאחריה בוטלו.</p>}
        {sp.get("declined") === "1" && <p className="rounded-xl bg-success-soft p-4 font-medium text-success">ההנהלה קיבלה את ההסבר שלך ותמצא מחליף אחר.</p>}
        {declineErr && <p role="alert" className="rounded-xl bg-danger-soft p-4 font-medium text-danger">{declineErr}</p>}
        {subs.length > 0 && (
          <section aria-labelledby="subs" className="rounded-xl border-2 border-warn/40 bg-warn-soft p-4">
            <h2 id="subs" className="text-lg font-bold text-warn">שובצת למילוי מקום ({subs.length})</h2>
            <p className="text-sm text-warn/90">השיעורים האלה נוספו למערכת שלך. אם אי אפשר, לחצו על &quot;יש לי בעיה&quot; והסבירו למה.</p>
            <ul className="mt-3 flex flex-col gap-2">
              {subs.map((x) => (
                <li key={`${x.date}${x.lessonId}`} className="rounded-xl bg-card p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p>
                      <strong>{formatDate(x.date)}, שעה {x.period}</strong> · {x.subject} · {x.classes}
                      {x.room ? <span className="text-muted"> · {x.room}</span> : null}
                      <span className="block text-sm text-muted">במקום {x.originalTeacher}{x.vstatus === "draft" ? " · טרם פורסם סופית" : ""}</span>
                    </p>
                    {x.declined ? <Badge tone="warn">הבקשה שלך אצל ההנהלה</Badge> : null}
                  </div>
                  {!x.declined && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-sm font-semibold text-primary">יש לי בעיה</summary>
                      <form onSubmit={submit(declineSubstitution)} className="mt-2 flex flex-col gap-2">
                        <input type="hidden" name="lessonId" value={x.lessonId} />
                        <input type="hidden" name="date" value={x.date} />
                        <label className="text-sm text-muted">מה הסיבה?
                          <select name="reason" className={input}>{DECLINE_REASONS.map((r) => <option key={r}>{r}</option>)}</select>
                        </label>
                        <label className="text-sm text-muted">הסבר קצר (חובה)
                          <textarea name="note" required minLength={3} maxLength={400} rows={2} className={input} />
                        </label>
                        <button className={btn + " w-fit"}>שליחה להנהלה</button>
                      </form>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        {unread > 0 && (
          <Link href="/demo/teacher/notifications" className="rounded-xl bg-primary-soft p-4 font-medium text-primary">יש לך {unread} עדכונים חדשים</Link>
        )}

        <Card>
          <h2 className="mb-3 text-lg font-bold">המערכת שלי</h2>
          {lessons.length === 0 ? <Empty>אין לך שיעורים ביום הזה.</Empty> : (
            <ul className="divide-y divide-line">
              {lessons.map((l, i) => (
                <li key={i} className="flex items-center gap-4 py-3">
                  <span className="grid size-9 place-items-center rounded-lg bg-primary-soft font-bold text-primary">{l.period}</span>
                  <span className="flex-1 font-medium">
                    {l.subject} · {l.classes}
                    {l.status === "cancelled" && <> <Badge tone="dangerSolid"><span aria-hidden>✕</span>מבוטל</Badge></>}
                    {l.status === "moved" && <> <Badge tone="primary">הועבר</Badge></>}
                    {l.isSubstitute && <> <Badge tone="warn">מילוי מקום</Badge></>}
                  </span>
                  <span className="hidden text-sm text-muted sm:inline">{l.room}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-bold">ההיעדרויות שדיווחתי</h2>
          {absences.length === 0 ? <Empty>אין היעדרויות פעילות.</Empty> : (
            <ul className="divide-y divide-line">
              {absences.map((a) => (
                <li key={a.id} className="flex items-center gap-3 py-3">
                  <span className="flex-1">
                    <strong>{formatDate(a.date)}</strong>
                    <span className="text-muted"> · {a.periodFrom === 0 && a.periodTo === 10 ? "כל היום" : `שעות ${a.periodFrom}–${a.periodTo}`} · {REASON[a.reason]}</span>
                  </span>
                  <button type="button" onClick={() => cancelAbsence(a.id)} className={btnGhost}>ביטול דיווח</button>
                </li>
              ))}
            </ul>
          )}
          {absences.some((a) => a.reason === "reserve") && (
            <form onSubmit={submit(returnFromReserve)} className="mt-3 flex flex-wrap items-end gap-2 rounded-xl bg-primary-soft p-3">
              <label className="text-sm">חזרתי ממילואים. אני מלמד/ת שוב מתאריך
                <input type="date" name="from" defaultValue={nextSchoolDay()} min={todayIL()} className={input + " !min-h-10"} />
              </label>
              <button className={btn + " !min-h-10 px-4 py-1"}>עדכון חזרה</button>
            </form>
          )}
          <p className="mt-3 text-sm text-muted">דיווח עד 20:00 נכנס לחישוב הרגיל. אחרי השעה הזו הוא מסומן כדיווח מאוחר. היום הלימודים הבא: {formatDate(nextSchoolDay())}.</p>
        </Card>
      </div>
    </DemoShell>
  );
}
