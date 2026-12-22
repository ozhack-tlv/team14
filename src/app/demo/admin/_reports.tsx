"use client";
// Every absence a teacher reported in this demo, listed for the admin right away, on any day.
// Lessons that still need a substitute are approved in the pending cards of their day; a report that leaves
// no lesson to approve (no lessons that day, or already covered) is still shown here, so no report is lost.
import Link from "next/link";
import { formatShort, weekdayName } from "@/lib/dates";
import { btnGhostSm } from "@/components/ui";
import { useDB } from "@/app/demo/_lib/store";
import { pendingLessons, reportedAbsences, reportReason } from "@/app/demo/_lib/pending";

export function ReportedAbsences({ date }: { date: string }) {
  const db = useDB();
  if (!db) return null;
  const reports = reportedAbsences(db);
  if (!reports.length) return null;
  // the pending cards of the displayed day already show these lessons with their "אישור" button
  const shownHere = new Set(pendingLessons(db, date).map((p) => p.absentId));
  const allClear = pendingLessons(db, date).length === 0;
  const rest = reports
    .filter((r) => !(r.date === date && r.waiting > 0 && shownHere.has(r.teacherId)))
    // nothing waits on this day ("הכל מסודר כרגע"): a report whose lessons are already covered adds nothing
    .filter((r) => !(allClear && r.date === date && r.waiting === 0 && r.lessons > 0));
  // something is waiting on another day and this day shows the "all clear" box: say where it waits
  const elsewhere = pendingLessons(db, date).length === 0 && reports.some((r) => r.waiting > 0 && r.date !== date);
  if (!rest.length && !elsewhere) return null;
  return (
    <section role="status" aria-labelledby="rep-h" className="enter flex flex-col gap-2 rounded-2xl border border-warn/40 bg-warn-soft/40 p-4">
      {rest.length > 0 && (
      <h2 id="rep-h" className="flex items-center gap-2 text-lg font-bold">
        <span aria-hidden className="grid size-7 place-items-center rounded-full bg-warn text-sm text-white">!</span>
        {rest.length === 1 ? "דיווח היעדרות חדש" : "דיווחי היעדרות חדשים"} ({rest.length})
      </h2>
      )}
      <ul className="flex flex-col gap-2">
        {rest.map((r) => {
          const hours = r.periodFrom > 0 || r.periodTo < 10 ? ", שעות " + r.periodFrom + "–" + r.periodTo : "";
          const state = r.waiting > 0
            ? (r.waiting === 1 ? "שיעור אחד מחכה לאישור מחליף" : r.waiting + " שיעורים מחכים לאישור מחליף")
            : r.lessons === 0 ? "אין למורה שיעורים ביום הזה, ולכן אין צורך במחליף"
            : "השיעורים של המורה ביום הזה כבר מטופלים (שובץ מחליף או בוטלו)";
          return (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-card px-3 py-2.5">
              <div className="min-w-0">
                <p className="font-semibold">{r.teacher} <span className="font-normal text-muted">· {reportReason(r.reason)}{hours}</span></p>
                <p className="text-sm text-muted">{weekdayName(r.date)}, <span className="tnum">{formatShort(r.date)}</span> · {state}</p>
              </div>
              {r.date !== date ? (
                <Link href={"/demo/admin?date=" + r.date} className={btnGhostSm}>{r.waiting > 0 ? "לאישור השיבוץ" : "ליום הזה"} ←</Link>
              ) : r.waiting > 0 ? (
                <a href="#pend-h" className={btnGhostSm}>לאישור השיבוץ ↓</a>
              ) : (
                <Link href={"/demo/admin/absences?date=" + r.date} className={btnGhostSm}>פרטי ההיעדרות</Link>
              )}
            </li>
          );
        })}
      </ul>
      {elsewhere && (
        <p className="text-sm font-semibold text-warn">יש שיעורים שמחכים לאישור בימים אחרים. לחצו על הדיווח כדי לעבור ליום שלו.</p>
      )}
    </section>
  );
}
