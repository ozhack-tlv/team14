"use client";
// Pending lessons as clean cards: the recommended substitute is shown inline with a one-tap "אישור".
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { mutate, useDB } from "@/app/demo/_lib/store";
import {
  approveAll, approveSubstitute, cancelPendingLesson, pendingLessons, setGuide, simulateAbsence, type PendingLesson,
} from "@/app/demo/_lib/pending";

const approveBtn = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-success px-5 font-bold text-white shadow-[0_6px_16px_-8px_rgb(42_101_68/0.8)] transition hover:brightness-110 active:translate-y-px disabled:opacity-50";

export function ApproveAllBar({ date, count }: { date: string; count: number }) {
  if (!count) return null;
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-success/25 bg-success-soft/60 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-bold">{count === 1 ? "שיעור אחד מחכה לאישור" : `${count} שיעורים מחכים לאישור`}</p>
        <p className="text-sm text-muted">המערכת כבר מצאה מחליף מתאים לכל שיעור. אפשר לאשר אחד־אחד או את כולם בבת אחת.</p>
      </div>
      <button type="button" className={approveBtn + " w-full shrink-0 sm:w-auto"} onClick={() => {
        const res = mutate((db) => approveAll(db, date));
        if (res.ok) setGuide({ kind: "approved", date, classId: res.classIds[0] });
      }}>
        <span aria-hidden>✓</span> אשר את כל השינויים ({count})
      </button>
    </div>
  );
}

export function PendingCard({ item, moreHref }: { item: PendingLesson; moreHref: string }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const approve = (teacherId?: string) => {
    const res = mutate((db) => approveSubstitute(db, item.date, item.lessonId, teacherId));
    if (!res.ok) { setErr(res.error ?? "לא הצלחנו לאשר."); return; }
    setGuide({ kind: "approved", date: item.date, classId: res.classIds[0] });
  };
  const cancel = () => {
    const res = mutate((db) => cancelPendingLesson(db, item.date, item.lessonId));
    if (!res.ok) setErr(res.error ?? "לא הצלחנו לבטל.");
  };
  const rec = item.recommended;
  return (
    <li className="enter flex flex-col gap-3 rounded-2xl border border-line bg-card p-4 shadow-[0_1px_2px_rgb(41_37_45/0.04)] transition-shadow hover:shadow-[0_8px_24px_-16px_rgb(41_37_45/0.35)]">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-strong">
          <span className="tnum text-lg font-bold leading-none">{item.period}</span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] leading-snug"><strong>{item.classes}</strong> <span className="text-muted">· {item.subject}</span></p>
          <p className="text-sm text-muted">שעה {item.period} · {item.absent} נעדר/ת</p>
        </div>
        <span className="shrink-0 rounded-full bg-warn-soft px-2.5 py-0.5 text-xs font-semibold text-warn">ממתין לאישור</span>
      </div>

      {rec ? (
        <div className="flex flex-col gap-3 rounded-xl bg-bg p-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-card text-sm font-bold text-primary-strong ring-1 ring-line">{rec.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("")}</span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted">המחליף/ה שהמערכת ממליצה</p>
              <p className="truncate text-base font-bold">{rec.name}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {rec.pills.map((p) => <span key={p} className="rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">{p}</span>)}
              </div>
            </div>
          </div>
          <button type="button" onClick={() => approve()} className={approveBtn + " w-full sm:w-auto"} aria-label={`אישור: ${rec.name} במקום ${item.absent}, ${item.subject}, ${item.classes}, שעה ${item.period}`}>
            <span aria-hidden>✓</span> אישור
          </button>
        </div>
      ) : (
        <p className="rounded-xl bg-warn-soft p-3 text-sm text-warn">לא נמצא מחליף פנוי לשיעור הזה. אפשר לבטל את השיעור או לבחור ידנית.</p>
      )}
      {err && <p role="alert" className="text-sm font-medium text-danger">{err}</p>}

      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="self-start text-sm font-semibold text-primary underline-offset-4 hover:underline">
        {open ? "הסתרת אפשרויות" : "עוד אפשרויות"}
      </button>
      {open && (
        <div className="flex flex-col gap-2 rounded-xl border border-dashed border-line p-3">
          {item.alternatives.length > 0 && <p className="text-xs font-semibold text-muted">מחליפים אחרים שפנויים</p>}
          {item.alternatives.map((c) => (
            <div key={c.teacherId} className="flex items-center justify-between gap-2 rounded-lg bg-bg px-3 py-2">
              <span className="min-w-0"><span className="font-semibold">{c.name}</span> <span className="text-xs text-muted">{c.pills.slice(0, -1).join(" · ")}</span></span>
              <button type="button" onClick={() => approve(c.teacherId)} className="min-h-9 shrink-0 rounded-lg border border-success/40 px-3 text-sm font-bold text-success hover:bg-success-soft">אישור</button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" onClick={cancel} className="min-h-9 rounded-lg border border-line px-3 text-sm font-medium text-danger hover:border-danger">ביטול השיעור</button>
            <Link href={moreHref} className="inline-flex min-h-9 items-center rounded-lg border border-line px-3 text-sm font-medium hover:border-primary hover:text-primary">עריכה מלאה בלוח</Link>
          </div>
        </div>
      )}
    </li>
  );
}

export function PendingList({ date, div }: { date: string; div?: string }) {
  const db = useDB();
  if (!db) return null;
  const items = pendingLessons(db, date).filter((p) => !div || p.divisions.includes(div));
  if (!items.length) return null;
  return (
    <ul className="flex flex-col gap-3">
      {items.map((p) => (
        <PendingCard key={p.lessonId} item={p} moreHref={`/demo/admin/schedules?view=class&mode=day&date=${date}&id=${p.classIds[0]}&edit=${p.lessonId}&sub=1`} />
      ))}
    </ul>
  );
}

export function pendingCount(db: Parameters<typeof pendingLessons>[0], date: string, div?: string) {
  return pendingLessons(db, date).filter((p) => !div || p.divisions.includes(div)).length;
}

/** Clean empty state: invite the visitor to report an absence, or send a quick demo report. */
export function CleanEmpty() {
  const router = useRouter();
  const goTeacher = () => {
    // sign in as a teacher who teaches the demo day, straight to the report form
    mutate((d) => {
      const t = d.lessons.find((l) => l.isActive && l.classIds.includes("cls_y2") && l.teacherId)?.teacherId;
      if (t) d.me.teacherId = t;
    });
    router.push("/demo/teacher/absence");
  };
  return (
    <section className="flex flex-col items-center gap-4 rounded-2xl border border-line bg-card px-5 py-10 text-center">
      <span aria-hidden className="grid size-14 place-items-center rounded-full bg-success-soft text-2xl text-success">✓</span>
      <div>
        <h2 className="text-xl font-bold">הכל מסודר כרגע</h2>
        <p className="mx-auto mt-1 max-w-md text-muted">דווח היעדרות כמורה כדי לראות את האלגוריתם משבץ בזמן אמת.</p>
      </div>
      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
        <button type="button" onClick={goTeacher} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 font-bold text-white transition hover:bg-primary-strong">דווח היעדרות כמורה</button>
        <button type="button" onClick={() => {
          const r = mutate((d) => simulateAbsence(d));
          if (r) { setGuide({ kind: "reported", date: r.date }); router.push(`/demo/admin?date=${r.date}`); }
        }} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-card px-5 font-semibold transition hover:border-primary hover:text-primary">שלח דיווח הדגמה מהיר</button>
      </div>
    </section>
  );
}
