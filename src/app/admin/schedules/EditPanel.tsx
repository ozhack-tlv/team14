import Link from "next/link";
import { Badge, Card, btn, btnGhost, input } from "@/components/ui";
import { rankSubstitutes, type BoardLesson } from "@/lib/schedule/board";
import { editLessonAction } from "../actions";

type Opt = { id: string; name: string };
const STATUS_LABEL = { regular: "רגיל", moved: "הועבר", cancelled: "בוטל", substitute: "מילוי מקום" } as const;

/** The lesson edit panel: one lesson at a time, with one-day vs permanent scope. */
export async function EditPanel({
  lesson, date, back, closeHref, sameClassLessons, teachers, rooms, times, showSub, subQuery, onlySubject, pick, versionState,
}: {
  lesson: BoardLesson; date: string | null; back: string; closeHref: string; sameClassLessons: BoardLesson[];
  teachers: Opt[]; rooms: Opt[]; times: Map<number, string>; showSub: boolean; subQuery: string; onlySubject: boolean;
  pick: string; versionState: "published" | "draft";
}) {
  const weekly = !date;
  const hidden = (op: string, scope: "day" | "weekly" | null) => (
    <>
      <input type="hidden" name="op" value={op} />
      {scope && <input type="hidden" name="scope" value={scope} />}
      <input type="hidden" name="date" value={date ?? ""} />
      <input type="hidden" name="lessonId" value={lesson.lessonId} />
      <input type="hidden" name="back" value={back} />
    </>
  );
  const period = lesson.period ?? lesson.originalPeriod;
  const cancelled = lesson.status === "cancelled";
  const ranking = date && !cancelled ? await rankSubstitutes(date, lesson.lessonId) : null;
  const top = ranking && !ranking.blocked ? ranking.candidates.find((c) => c.available && c.teacherId !== lesson.teacherId) : undefined;
  const visibility = versionState === "published" ? "המערכת ליום הזה כבר פורסמה: התלמידים יראו את השינוי מיד." : "השינוי יישמר בטיוטה. התלמידים יראו אותו אחרי הפרסום.";
  const listHref = `${closeHref.split("&edit=")[0]}&edit=${lesson.lessonId}&sub=1`;
  const cancelForm = (label = "ביטול השיעור") => (
    <form action={editLessonAction}>{hidden("cancel", "day")}<button className={btnGhost + " !min-h-10 px-4 py-1 text-sm text-danger"}>{label}</button></form>
  );
  const q = subQuery.trim();
  const pickHref = (teacherId: string) => {
    const u = new URL(back, "http://x");
    u.searchParams.set("sub", "1");
    if (q) u.searchParams.set("sq", q);
    if (onlySubject) u.searchParams.set("ssub", "1");
    if (teacherId) u.searchParams.set("pick", teacherId); else u.searchParams.delete("pick");
    return `${u.pathname}?${u.searchParams.toString()}`;
  };
  const list = (ranking?.candidates ?? [])
    .filter((c) => (!q || c.name.includes(q)) && (!onlySubject || c.good.includes("מלמד/ת את אותו מקצוע")))
    .slice(0, 14);

  return (
    <Card className="flex flex-col gap-4 lg:sticky lg:top-24">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">{lesson.subject}</h2>
          <p className="text-sm text-muted">{lesson.classNames.slice(0, 4).join(", ")}{lesson.classNames.length > 4 ? ` ועוד ${lesson.classNames.length - 4}` : ""}</p>
        </div>
        <Link href={closeHref} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-bg hover:text-fg" aria-label="סגירת חלונית העריכה">✕</Link>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted">שעה</dt><dd>{period} <span dir="ltr" className="text-muted">({times.get(period)})</span></dd>
        <dt className="text-muted">מורה</dt><dd>{lesson.teacher ?? "—"}{lesson.originalTeacher && lesson.teacherId !== lesson.originalTeacherId && <span className="block text-xs text-muted">במקום {lesson.originalTeacher}</span>}</dd>
        <dt className="text-muted">חדר</dt><dd>{lesson.room ?? "—"}</dd>
        <dt className="text-muted">סטטוס</dt><dd><Badge tone={lesson.status === "cancelled" ? "danger" : lesson.status === "regular" ? "neutral" : "primary"}>{STATUS_LABEL[lesson.status]}</Badge>{lesson.locked && " 🔒 נעול"}</dd>
      </dl>
      <p className="rounded-lg bg-bg p-2 text-xs text-muted">{weekly ? "מצב שבועי: כל שינוי כאן הוא קבוע במערכת השבועית." : "שינוי חד-פעמי ליום הזה. אפשר לבחור גם \"קבוע\" בשינוי מורה, חדר או שעה."}</p>

      {!weekly && (
        <>
          {cancelled && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-danger/40 bg-danger-soft p-3 text-sm">
              <p className="flex-1 font-semibold text-danger">השיעור מופיע כמבוטל.</p>
              <form action={editLessonAction}>{hidden("restore", "day")}<button className={btnGhost + " !min-h-10 px-4 py-1 text-sm"}>החזרת השיעור</button></form>
            </div>
          )}
          {ranking && !showSub && (
            <div role="region" aria-label="הצעת מחליף" className="flex flex-col gap-2 rounded-xl border-2 border-primary bg-primary-soft p-3 text-sm">
              {ranking.blocked ? (
                <p className="rounded-lg bg-warn-soft p-2 text-warn">{ranking.blocked}</p>
              ) : top ? (
                <>
                  <p className="text-xs font-semibold text-muted">המחליף המוצע</p>
                  <p className="text-base font-bold">{top.name}</p>
                  <div className="flex flex-wrap gap-1">
                    {top.good.map((g) => <Badge key={g} tone="success">{g}</Badge>)}
                    {top.bad.map((b) => <Badge key={b} tone="warn">{b}</Badge>)}
                  </div>
                  <p className="text-muted">{visibility} {top.name} יקבל/תקבל התראה.</p>
                </>
              ) : (
                <p className="font-semibold">אין כרגע מורה פנוי לשעה הזו.</p>
              )}
              <div className="mt-1 flex flex-wrap gap-2">
                {top && (
                  <form action={editLessonAction}>{hidden("substitute", "day")}<input type="hidden" name="teacherId" value={top.teacherId} />
                    <button className={btn + " !min-h-10 px-4 py-1 text-sm"}>אישור {top.name}</button>
                  </form>
                )}
                {!ranking.blocked && <Link href={listHref} className={btnGhost + " !min-h-10 px-4 py-1 text-sm"}>{top ? "מורה אחר" : "כל המורים"}</Link>}
                {cancelForm(top ? "ביטול השיעור במקום" : "ביטול השיעור")}
              </div>
            </div>
          )}
          {ranking && showSub && (
            <div className="flex flex-col gap-2 rounded-xl border border-line p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold">מי זמין לשעה {period}</h3>
                <div className="flex gap-2">
                  <Link href={`${closeHref.split("&edit=")[0]}&edit=${lesson.lessonId}`} className={btnGhost + " !min-h-9 px-3 py-1 text-sm"}>חזרה להצעה</Link>
                  {cancelForm()}
                </div>
              </div>
              {ranking.blocked && <p className="rounded-lg bg-warn-soft p-2 text-sm text-warn">{ranking.blocked}</p>}
              {(() => {
                const chosen = ranking.candidates.find((c) => c.teacherId === pick && c.available);
                if (!chosen || ranking.blocked) return null;
                return (
                  <div role="region" aria-label="אישור שיבוץ" className="rounded-xl border-2 border-primary bg-primary-soft p-3 text-sm">
                    <p className="font-semibold">לשבץ את {chosen.name} ל{lesson.subject}, שעה {period}?</p>
                    <p className="mt-1 text-muted">
                      {visibility} {chosen.name} יקבל/תקבל התראה.
                    </p>
                    <div className="mt-2 flex gap-2">
                      <form action={editLessonAction}>{hidden("substitute", "day")}<input type="hidden" name="teacherId" value={chosen.teacherId} />
                        <button className={btn + " !min-h-10 px-4 py-1 text-sm"}>אישור השיבוץ</button>
                      </form>
                      <Link href={pickHref("")} className={btnGhost + " !min-h-10 px-4 py-1 text-sm"}>ביטול</Link>
                    </div>
                  </div>
                );
              })()}
              <form className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="view" value={back.includes("view=") ? new URL(back, "http://x").searchParams.get("view") ?? "class" : "class"} />
                {[...new URL(back, "http://x").searchParams.entries()].filter(([k]) => !["sq", "ssub", "msg", "err"].includes(k) && k !== "view").map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
                <input type="hidden" name="sub" value="1" />
                <label htmlFor="sub-q" className="sr-only">חיפוש מורה מחליף לפי שם</label>
                <input id="sub-q" name="sq" defaultValue={q} placeholder="חיפוש מורה" className={input + " max-w-44 py-1.5"} />
                <label className="flex items-center gap-1 text-xs text-muted"><input type="checkbox" name="ssub" value="1" defaultChecked={onlySubject} /> רק אותו מקצוע</label>
                <button className={btnGhost + " px-3 py-1.5 text-sm"} aria-label="סינון רשימת המחליפים">סינון</button>
              </form>
              <ul className="flex max-h-80 flex-col gap-1.5 overflow-auto">
                {list.map((c) => (
                  <li key={c.teacherId} className={`flex items-start gap-2 rounded-lg border p-2 text-sm ${c.available ? "border-line" : "border-line bg-bg opacity-70"}`}>
                    <div className="flex-1">
                      <strong>{c.name}</strong>
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {c.good.map((g) => <Badge key={g} tone="success">{g}</Badge>)}
                        {c.bad.map((b) => <Badge key={b} tone={b.startsWith("כבר ") ? "warn" : "danger"}>{b}</Badge>)}
                      </div>
                    </div>
                    {c.available && !ranking.blocked && (
                      <Link href={pickHref(c.teacherId)} aria-label={`בחירת ${c.name} כמחליף/ה`} className={(pick === c.teacherId ? btn : btnGhost) + " !min-h-9 px-3 py-1 text-sm"}>בחירה</Link>
                    )}
                  </li>
                ))}
                {list.length === 0 && <li className="text-sm text-muted">לא נמצאו מורים.</li>}
              </ul>
            </div>
          )}
        </>
      )}

      <details className="rounded-xl border border-line p-3" open={weekly}>
        <summary className="cursor-pointer font-semibold">שינוי מורה</summary>
        <form action={editLessonAction} className="mt-2 flex flex-col gap-2">
          {hidden("teacher", weekly ? "weekly" : null)}
          <select name="teacherId" className={input} defaultValue={lesson.teacherId ?? ""}>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          {!weekly && <ScopeChoice />}
          <button className={btn + " w-fit px-4 py-2 text-sm"}>שמירה</button>
        </form>
      </details>

      <details className="rounded-xl border border-line p-3">
        <summary className="cursor-pointer font-semibold">שינוי חדר</summary>
        <form action={editLessonAction} className="mt-2 flex flex-col gap-2">
          {hidden("room", weekly ? "weekly" : null)}
          <select name="roomId" className={input} defaultValue={lesson.roomId ?? ""}><option value="">ללא חדר</option>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
          {!weekly && <ScopeChoice />}
          <button className={btn + " w-fit px-4 py-2 text-sm"}>שמירה</button>
        </form>
      </details>

      <details className="rounded-xl border border-line p-3">
        <summary className="cursor-pointer font-semibold">הקדמה, דחייה והחלפת שעות</summary>
        <form action={editLessonAction} className="mt-2 flex flex-col gap-2">
          {hidden("move", weekly ? "weekly" : null)}
          <label className="text-sm text-muted">העברה לשעה
            <select name="period" className={input} defaultValue={period}>{Array.from({ length: 10 }, (_, i) => i + 1).map((p) => <option key={p} value={p}>{p} · {times.get(p)}</option>)}</select>
          </label>
          {!weekly && <ScopeChoice />}
          <button className={btn + " w-fit px-4 py-2 text-sm"}>העברה</button>
        </form>
        <form action={editLessonAction} className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
          {hidden("swap", weekly ? "weekly" : null)}
          <label className="text-sm text-muted">החלפה עם שיעור אחר של הכיתה
            <select name="withLessonId" className={input}>
              {sameClassLessons.filter((l) => l.lessonId !== lesson.lessonId && l.period !== null).map((l) => <option key={l.lessonId} value={l.lessonId}>שעה {l.period}: {l.subject}</option>)}
            </select>
          </label>
          {!weekly && <ScopeChoice />}
          <button className={btnGhost + " w-fit text-sm"}>החלפת שעות</button>
        </form>
      </details>

      {!weekly && (
        <details className="rounded-xl border border-line p-3">
          <summary className="cursor-pointer font-semibold">הערה</summary>
          <form action={editLessonAction} className="mt-2 flex flex-col gap-2">
            {hidden("note", "day")}
            <input name="note" defaultValue={lesson.note ?? ""} maxLength={200} className={input} placeholder="הערה לשיעור הזה" />
            <button className={btnGhost + " w-fit text-sm"}>שמירת הערה</button>
          </form>
        </details>
      )}

      <form action={editLessonAction}>
        {hidden("lock", weekly ? "weekly" : "day")}
        <button className={btnGhost + " text-sm"}>{lesson.locked ? "ביטול נעילה" : "נעילת השיעור מפני שינויים אוטומטיים"}</button>
      </form>
    </Card>
  );
}

function ScopeChoice() {
  return (
    <div className="flex gap-4 text-sm">
      <label className="flex items-center gap-1"><input type="radio" name="scope" value="day" defaultChecked /> רק ליום הזה</label>
      <label className="flex items-center gap-1"><input type="radio" name="scope" value="weekly" /> קבוע במערכת השבועית</label>
    </div>
  );
}
