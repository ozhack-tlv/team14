"use client";
import Link from "next/link";
import { Badge, StateTag, btnDangerSm, btnGhostSm, btnSm, input } from "@/components/ui";
import type { BoardLesson } from "@/lib/schedule/board";
import { rankSubstitutes } from "@/app/demo/_lib/core";
import type { DB } from "@/app/demo/_lib/db";
import { GetForm, useAct } from "../_parts";
import { editLessonAction } from "../_actions";

type Opt = { id: string; name: string };
const STATE = { regular: "regular", moved: "moved", cancelled: "cancelled", substitute: "substitute" } as const;

/** The lesson edit panel: one lesson at a time, with one-day vs permanent scope. */
export function EditPanel({
  db, lesson, date, back, closeHref, sameClassLessons, teachers, rooms, times, showSub, subQuery, onlySubject, pick, versionState,
}: {
  db: DB; lesson: BoardLesson; date: string | null; back: string; closeHref: string; sameClassLessons: BoardLesson[];
  teachers: Opt[]; rooms: Opt[]; times: Map<number, string>; showSub: boolean; subQuery: string; onlySubject: boolean;
  pick: string; versionState: "published" | "draft";
}) {
  const act = useAct();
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
  const ranking = date ? rankSubstitutes(db, date, lesson.lessonId) : null;
  const top = ranking && !ranking.blocked ? ranking.candidates.find((c) => c.available && c.teacherId !== lesson.teacherId) : undefined;
  const visibility = versionState === "published" ? "המערכת ליום הזה כבר פורסמה: התלמידים יראו את השינוי מיד." : "השינוי יישמר בטיוטה. התלמידים יראו אותו אחרי הפרסום.";
  const listHref = `${closeHref.split("&edit=")[0]}&edit=${lesson.lessonId}&sub=1`;
  const cancelForm = (label = "ביטול השיעור") => (
    <form action={act(editLessonAction, { scroll: false })}>{hidden("cancel", "day")}<button className={btnDangerSm}><span aria-hidden>✕</span>{label}</button></form>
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
    <aside aria-labelledby="panel-h" className="enter flex flex-col gap-3 rounded-xl border border-line bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id="panel-h" className="text-lg font-bold outline-none">{lesson.subject}</h2>
          <p className="text-sm text-muted">{lesson.classNames.slice(0, 4).join(", ")}{lesson.classNames.length > 4 ? ` ועוד ${lesson.classNames.length - 4}` : ""}</p>
        </div>
        <Link href={closeHref} scroll={false} className="grid size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-bg hover:text-fg" aria-label="סגירת החלונית (Esc)">✕</Link>
      </div>
      <dl className="grid grid-cols-[4rem_1fr] gap-x-3 gap-y-1 border-y border-line py-2 text-sm">
        <dt className="text-muted">שעה</dt><dd>{period} <span dir="ltr" className="tnum text-muted">{times.get(period)}</span></dd>
        <dt className="text-muted">מורה</dt><dd>{lesson.teacher ?? "—"}{lesson.originalTeacher && lesson.teacherId !== lesson.originalTeacherId && <span className="block text-xs text-muted">במקום {lesson.originalTeacher}</span>}</dd>
        <dt className="text-muted">חדר</dt><dd>{lesson.room ?? "—"}</dd>
        <dt className="text-muted">מצב</dt><dd className="flex flex-wrap gap-1"><StateTag state={STATE[lesson.status]} />{lesson.locked && <Badge>🔒 נעול</Badge>}</dd>
      </dl>
      <p className="text-xs text-muted">{weekly ? "מצב שבועי: כל שינוי כאן קבוע במערכת השבועית." : "שינוי חד-פעמי ליום הזה. בשינוי מורה, חדר או שעה אפשר לבחור גם \"קבוע\"."}</p>

      {!weekly && (
        <>
          {cancelled && (
            <div className="cancelled flex flex-wrap items-center gap-2 rounded-lg p-3 text-sm">
              <p className="flex-1 font-semibold text-danger"><span aria-hidden>✕ </span>{lesson.manual ? "בוטל בהחלטת ההנהלה" : "בוטל כי אין מחליף"}{versionState === "published" ? ", התלמידים רואים זאת" : ", בטיוטה"}.</p>
              {!lesson.manual && <form action={act(editLessonAction, { scroll: false })}>{hidden("cancel", "day")}<button className={btnSm}>אישור הביטול</button></form>}
              <form action={act(editLessonAction, { scroll: false })}>{hidden("restore", "day")}<button className={btnGhostSm}>החזרת השיעור</button></form>
            </div>
          )}
          {ranking && !showSub && lesson.status === "substitute" && (
            <div role="region" aria-label="מחליף משובץ" className="flex flex-col gap-2 rounded-lg border border-line bg-bg p-3 text-sm">
              <p><span className="font-semibold">⇄ מילוי מקום:</span> {lesson.teacher} {lesson.originalTeacher && <span className="text-muted">במקום {lesson.originalTeacher}</span>}</p>
              <p className="text-xs text-muted">{versionState === "published" ? "התלמידים רואים את השינוי." : "שמור בטיוטה. התלמידים יראו אותו אחרי הפרסום."}</p>
              <div className="flex flex-wrap gap-2">
                <Link href={listHref} scroll={false} className={btnGhostSm}>החלפה במורה אחר</Link>
                <form action={act(editLessonAction, { scroll: false })}>{hidden("restore", "day")}<button className={btnGhostSm}>החזרה למורה המקורי</button></form>
                {cancelForm()}
              </div>
            </div>
          )}
          {ranking && !showSub && lesson.status !== "substitute" && (
            <div role="region" aria-label="הצעת מחליף" className="flex flex-col gap-2 rounded-lg border border-primary/40 bg-primary-soft/60 p-3 text-sm">
              {ranking.blocked ? (
                <p className="rounded-lg bg-warn-soft p-2 text-warn">{ranking.blocked}</p>
              ) : top ? (
                <>
                  <p className="text-xs font-semibold text-muted">{cancelled ? "אפשר להחזיר את השיעור עם מחליף" : "המחליף המוצע"}</p>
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
                  <form action={act(editLessonAction, { scroll: false })}>{hidden("substitute", "day")}<input type="hidden" name="teacherId" value={top.teacherId} />
                    <button className={btnSm}>אישור {top.name}</button>
                  </form>
                )}
                {!ranking.blocked && <Link href={listHref} scroll={false} className={btnGhostSm}>{top ? "מורה אחר" : "כל המורים"}</Link>}
                {!cancelled && cancelForm(top ? "ביטול השיעור במקום" : "ביטול השיעור")}
              </div>
            </div>
          )}
          {ranking && showSub && (
            <div className="flex flex-col gap-2 rounded-lg border border-line p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold">מי זמין לשעה {period}</h3>
                <div className="flex gap-2">
                  <Link href={`${closeHref.split("&edit=")[0]}&edit=${lesson.lessonId}`} scroll={false} className={btnGhostSm}>חזרה להצעה</Link>
                  {cancelForm()}
                </div>
              </div>
              {ranking.blocked && <p className="rounded-lg bg-warn-soft p-2 text-sm text-warn">{ranking.blocked}</p>}
              {(() => {
                const chosen = ranking.candidates.find((c) => c.teacherId === pick && c.available);
                if (!chosen || ranking.blocked) return null;
                return (
                  <div role="region" aria-label="אישור שיבוץ" className="enter rounded-lg border border-primary bg-primary-soft p-3 text-sm">
                    <p className="font-semibold">לשבץ את {chosen.name} ל{lesson.subject}, שעה {period}?</p>
                    <p className="mt-1 text-muted">
                      {visibility} {chosen.name} יקבל/תקבל התראה.
                    </p>
                    <div className="mt-2 flex gap-2">
                      <form action={act(editLessonAction, { scroll: false })}>{hidden("substitute", "day")}<input type="hidden" name="teacherId" value={chosen.teacherId} />
                        <button className={btnSm}>אישור השיבוץ</button>
                      </form>
                      <Link href={pickHref("")} scroll={false} className={btnGhostSm}>לא עכשיו</Link>
                    </div>
                  </div>
                );
              })()}
              <GetForm className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="view" value={back.includes("view=") ? new URL(back, "http://x").searchParams.get("view") ?? "class" : "class"} />
                {[...new URL(back, "http://x").searchParams.entries()].filter(([k]) => !["sq", "ssub", "msg", "err"].includes(k) && k !== "view").map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
                <input type="hidden" name="sub" value="1" />
                <label htmlFor="sub-q" className="sr-only">חיפוש מורה מחליף לפי שם</label>
                <input id="sub-q" name="sq" type="search" defaultValue={q} placeholder="חיפוש מורה" className={input + " !min-h-9 max-w-44 !py-1 text-sm"} />
                <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="ssub" value="1" defaultChecked={onlySubject} className="size-4 accent-[var(--color-primary)]" /> רק אותו מקצוע</label>
                <button className={btnGhostSm} aria-label="סינון רשימת המחליפים">סינון</button>
              </GetForm>
              <ul className="flex max-h-80 flex-col divide-y divide-line overflow-auto rounded-md border border-line">
                {list.map((c) => (
                  <li key={c.teacherId} className={`flex items-center gap-2 px-2.5 py-2 text-sm ${c.available ? "" : "bg-bg"} ${pick === c.teacherId ? "bg-primary-soft" : ""}`}>
                    <div className="flex-1">
                      <strong className={c.available ? "" : "text-muted"}>{c.name}</strong>{!c.available && <span className="text-xs text-muted"> (לא זמין/ה)</span>}
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {c.good.map((g) => <Badge key={g} tone="success">{g}</Badge>)}
                        {c.bad.map((b) => <Badge key={b} tone={b.startsWith("כבר ") ? "warn" : "danger"}>{b}</Badge>)}
                      </div>
                    </div>
                    {c.available && !ranking.blocked && (
                      <Link href={pickHref(c.teacherId)} aria-label={`בחירת ${c.name} כמחליף/ה`} scroll={false} className={pick === c.teacherId ? btnSm : btnGhostSm}>בחירה</Link>
                    )}
                  </li>
                ))}
                {list.length === 0 && <li className="px-2.5 py-2 text-sm text-muted">לא נמצאו מורים. נסו לנקות את החיפוש או לבטל את &quot;רק אותו מקצוע&quot;.</li>}
              </ul>
            </div>
          )}
        </>
      )}

      <details className="rounded-lg border border-line" open={weekly}>
        <summary className="disclose px-3 py-2 text-sm font-semibold">שינוי מורה</summary>
        <form action={act(editLessonAction, { scroll: false })} className="flex flex-col gap-2 border-t border-line p-3">
          {hidden("teacher", weekly ? "weekly" : null)}
          <select name="teacherId" className={input} defaultValue={lesson.teacherId ?? ""}>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          {!weekly && <ScopeChoice />}
          <button className={btnSm + " w-fit"}>שמירה</button>
        </form>
      </details>

      <details className="rounded-lg border border-line">
        <summary className="disclose px-3 py-2 text-sm font-semibold">שינוי חדר</summary>
        <form action={act(editLessonAction, { scroll: false })} className="flex flex-col gap-2 border-t border-line p-3">
          {hidden("room", weekly ? "weekly" : null)}
          <select name="roomId" className={input} defaultValue={lesson.roomId ?? ""}><option value="">ללא חדר</option>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
          {!weekly && <ScopeChoice />}
          <button className={btnSm + " w-fit"}>שמירה</button>
        </form>
      </details>

      <details className="rounded-lg border border-line">
        <summary className="disclose px-3 py-2 text-sm font-semibold">הקדמה, דחייה והחלפת שעות</summary>
        <form action={act(editLessonAction, { scroll: false })} className="flex flex-col gap-2 border-t border-line p-3">
          {hidden("move", weekly ? "weekly" : null)}
          <label className="text-sm text-muted">העברה לשעה
            <select name="period" className={input} defaultValue={period}>{Array.from({ length: 10 }, (_, i) => i + 1).map((p) => <option key={p} value={p}>{p} · {times.get(p)}</option>)}</select>
          </label>
          {!weekly && <ScopeChoice />}
          <button className={btnSm + " w-fit"}>העברה</button>
        </form>
        <form action={act(editLessonAction, { scroll: false })} className="flex flex-col gap-2 border-t border-line p-3">
          {hidden("swap", weekly ? "weekly" : null)}
          <label className="text-sm text-muted">החלפה עם שיעור אחר של הכיתה
            <select name="withLessonId" className={input}>
              {sameClassLessons.filter((l) => l.lessonId !== lesson.lessonId && l.period !== null).map((l) => <option key={l.lessonId} value={l.lessonId}>שעה {l.period}: {l.subject}</option>)}
            </select>
          </label>
          {!weekly && <ScopeChoice />}
          <button className={btnGhostSm + " w-fit"}>החלפת שעות</button>
        </form>
      </details>

      {!weekly && (
        <details className="rounded-lg border border-line">
          <summary className="disclose px-3 py-2 text-sm font-semibold">הערה</summary>
          <form action={act(editLessonAction, { scroll: false })} className="flex flex-col gap-2 border-t border-line p-3">
            {hidden("note", "day")}
            <input name="note" defaultValue={lesson.note ?? ""} maxLength={200} className={input} placeholder="הערה לשיעור הזה" />
            <button className={btnGhostSm + " w-fit"}>שמירת הערה</button>
          </form>
        </details>
      )}

      <form action={act(editLessonAction, { scroll: false })}>
        {hidden("lock", weekly ? "weekly" : "day")}
        <button className="text-sm text-muted underline underline-offset-2 hover:text-primary">{lesson.locked ? "ביטול נעילה" : "נעילת השיעור מפני שינויים אוטומטיים"}</button>
      </form>
    </aside>
  );
}

function ScopeChoice() {
  return (
    <fieldset className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      <legend className="sr-only">לכמה זמן השינוי</legend>
      <label className="flex items-center gap-1.5"><input type="radio" name="scope" value="day" defaultChecked className="size-4 accent-[var(--color-primary)]" /> רק ליום הזה</label>
      <label className="flex items-center gap-1.5"><input type="radio" name="scope" value="weekly" className="size-4 accent-[var(--color-primary)]" /> קבוע במערכת השבועית</label>
    </fieldset>
  );
}
