"use client";
import Link from "next/link";
import { Empty, Notice, StateTag, btnGhostSm, btnSm, input } from "@/components/ui";
import { PanelFocus } from "@/components/PanelFocus";
import { addDays, formatShort, isSchoolDay, nextSchoolDay, weekdayName } from "@/lib/dates";
import type { BoardLesson } from "@/lib/schedule/board";
import { EVENT_KINDS, eventWhen } from "@/lib/eventKinds";
import { boardLessons, classEvents } from "@/app/demo/_lib/core";
import { CLASSES, GRADES, ROOMS, STUDY_GROUPS } from "@/app/demo/_lib/school";
import { DemoLoading, DemoShell, adminNav } from "@/app/demo/_lib/ui";
import { publish } from "../_actions";
import { GetForm, Submit, TIMES, useAct, useAdmin, useSP } from "../_parts";
import { DragBoard, type PeriodRow } from "./DragBoard";
import { EditPanel } from "./EditPanel";

const VIEWS = { class: "כיתה", teacher: "מורה", room: "חדר", group: "מגמה / הקבצה" } as const;
type View = keyof typeof VIEWS;
const DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי"];

export default function DemoSchedulesPage() {
  const s = useAdmin();
  const sp = useSP();
  const act = useAct();
  if (!s) return <DemoLoading nav={adminNav} wide />;
  const { db, user } = s;

  const view: View = (Object.keys(VIEWS) as View[]).includes(sp.str("view") as View) ? (sp.str("view") as View) : "class";
  const mode = sp.str("mode") === "week" ? "week" : "day";
  const dateRaw = sp.str("date");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) && isSchoolDay(dateRaw) ? dateRaw : nextSchoolDay();
  const id = sp.str("id");
  const q = sp.str("q").trim();
  const editId = sp.str("edit");

  const teachersAll = db.teachers.filter((t) => t.active).sort((a, b) => a.fullName.localeCompare(b.fullName, "he")).map((t) => ({ id: t.id, name: t.fullName }));
  const roomsAll = [...ROOMS].sort((a, b) => a.name.localeCompare(b.name, "he"));
  const gradeId = sp.str("grade") || (CLASSES.find((c) => c.id === id)?.gradeId ?? "");
  let matches: { id: string; name: string }[] = [];
  if (view === "teacher") matches = teachersAll.filter((t) => !q || t.name.includes(q)).slice(0, 18);
  if (view === "room") matches = roomsAll.filter((r) => !q || r.name.includes(q)).slice(0, 18);
  if (view === "group") matches = STUDY_GROUPS.filter((g) => g.kind !== "whole_class" && (!q || g.name.includes(q))).slice(0, 18).map((g) => ({ id: g.id, name: g.name }));

  const { lessons: all, version, versionId } = boardLessons(db, mode === "week" ? { week: true } : { date });
  const mine = !id ? [] : all.filter((l) =>
    view === "class" ? l.classIds.includes(id)
    : view === "teacher" ? l.teacherId === id || l.originalTeacherId === id
    : view === "room" ? l.roomId === id
    : l.groupId === id);

  const params = (extra: Record<string, string | null>) => {
    const u = new URLSearchParams({ view, mode, date, ...(id ? { id } : {}), ...(gradeId ? { grade: gradeId } : {}), ...(q ? { q } : {}) });
    for (const [k, v] of Object.entries(extra)) v === null ? u.delete(k) : u.set(k, v);
    return `/demo/admin/schedules?${u.toString()}`;
  };
  const edit = editId ? all.find((l) => l.lessonId === editId) : undefined;
  const backParams = new URLSearchParams({ view, mode, date, ...(id ? { id } : {}), ...(gradeId ? { grade: gradeId } : {}), ...(editId ? { edit: editId } : {}) });
  const back = `/demo/admin/schedules?${backParams.toString()}`;
  const lessonHref = (l: BoardLesson) => params({ edit: l.lessonId, sub: null, msg: null, err: null });

  const maxP = Math.max(8, ...mine.map((l) => Math.max(l.originalPeriod, l.period ?? 0)));
  const rows: PeriodRow[] = Array.from({ length: maxP }, (_, i) => i + 1).map((p) => ({
    period: p, time: TIMES.get(p) ?? "",
    cells: mine.filter((l) => l.period === p || (l.period === null && l.originalPeriod === p)).map((l) => ({
      lessonId: l.lessonId, subject: l.subject, status: l.status, note: l.note, locked: l.locked, href: lessonHref(l), selected: l.lessonId === editId,
      roomChanged: l.period !== null && l.roomId !== l.originalRoomId,
      draft: version === "draft" && (l.status !== "regular" || l.roomId !== l.originalRoomId),
      sub: view === "class" ? l.teacher ?? "ללא מורה" : view === "teacher" ? l.classNames.slice(0, 3).join(", ") + (l.classNames.length > 3 ? "…" : "") : `${l.teacher ?? ""}, ${l.classNames.slice(0, 2).join(", ")}`,
      room: l.room, original: l.originalPeriod,
    })),
  }));
  const entityName = !id ? "" : view === "class" ? (CLASSES.find((c) => c.id === id)?.name ?? "")
    : view === "teacher" ? (teachersAll.find((t) => t.id === id)?.name ?? "")
    : view === "room" ? (roomsAll.find((r) => r.id === id)?.name ?? "")
    : (STUDY_GROUPS.find((g) => g.id === id)?.name ?? "");
  const dayEvents = view === "class" && mode === "day" && id && gradeId ? classEvents(db, id, gradeId, [date]) : [];
  const shift = (dir: 1 | -1) => { let d = addDays(date, dir); while (!isSchoolDay(d)) d = addDays(d, dir); return d; };
  const state = mode === "week" ? <StateTag state="regular" text="מערכת קבועה" />
    : version === "published" ? <StateTag state="published" text="פורסם, התלמידים רואים" />
    : version === "draft" ? <StateTag state="draft" text="טיוטה, התלמידים עוד לא רואים" />
    : <StateTag state="regular" text="מערכת קבועה, אין שינויים" />;
  const seg = (on: boolean) => `rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${on ? "bg-card text-primary shadow-[0_0_0_1px_var(--color-line)]" : "text-muted hover:text-fg"}`;
  const chip = (on: boolean) => `rounded-md border px-2.5 py-1 text-sm font-semibold transition-colors ${on ? "border-primary bg-primary text-white" : "border-line bg-card hover:border-primary hover:text-primary"}`;
  const pendingCount = all.filter((l) => l.status !== "regular" || l.roomId !== l.originalRoomId).length;
  const msg = sp.str("msg");
  const err = sp.str("err");

  return (
    <DemoShell nav={adminNav} who={user.name} wide>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold">{id ? entityName : "מערכות שעות"}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
              {mode === "week" ? <span>מערכת שבועית</span> : <span>{weekdayName(date)}, <span className="tnum">{formatShort(date)}</span></span>}
              {state}
            </div>
          </div>
        </div>

        {mode === "day" && version === "draft" && versionId && (
          <div className="draft-frame flex flex-col gap-2 rounded-lg bg-warn-soft px-4 py-2.5 sm:flex-row sm:items-center">
            <p className="flex-1 text-sm font-medium text-warn"><span aria-hidden>◌ </span><strong>טרם פורסם לתלמידים.</strong> {pendingCount} שינויים ב{weekdayName(date)} שמורים בטיוטה, והתלמידים עדיין רואים את המערכת הקודמת.</p>
            <form action={act(publish)}>
              <input type="hidden" name="date" value={date} /><input type="hidden" name="version" value={versionId} />
              <input type="hidden" name="back" value={params({ msg: null, err: null })} />
              <Submit className={btnSm} pendingText="מפרסם…">פרסום לתלמידים עכשיו</Submit>
            </form>
          </div>
        )}
        {msg && (
          <Notice tone="success">{msg} {mode === "day" && (version === "published" ? "השינוי גלוי לתלמידים כבר עכשיו." : "נשמר בטיוטה. התלמידים יראו אותו אחרי הפרסום.")}</Notice>
        )}
        {err && <Notice tone="danger">{err}</Notice>}

        <section aria-label="בחירת מערכת" className="flex flex-col gap-2.5 rounded-xl border border-line bg-card p-3">
          <div className="flex flex-wrap items-center gap-2">
            <nav aria-label="סוג מערכת" className="flex flex-wrap rounded-lg border border-line bg-bg p-0.5">
              {(Object.keys(VIEWS) as View[]).map((v) => (
                <Link key={v} href={`/demo/admin/schedules?view=${v}&mode=${mode}&date=${date}`} aria-current={v === view ? "page" : undefined} className={seg(v === view)}>{VIEWS[v]}</Link>
              ))}
            </nav>
            <nav aria-label="יומית או שבועית" className="flex rounded-lg border border-line bg-bg p-0.5">
              <Link href={params({ mode: "day", edit: null })} aria-current={mode === "day" ? "page" : undefined} className={seg(mode === "day")}>יום</Link>
              <Link href={params({ mode: "week", edit: null })} aria-current={mode === "week" ? "page" : undefined} className={seg(mode === "week")}>שבוע קבוע</Link>
            </nav>
            {mode === "day" && (
              <div className="flex items-center gap-1 sm:ms-auto">
                <Link href={params({ date: shift(-1), edit: null })} className={btnGhostSm + " !px-2.5"} aria-label="היום הקודם">›</Link>
                <GetForm className="flex items-center gap-1">
                  <input type="hidden" name="view" value={view} /><input type="hidden" name="mode" value={mode} />
                  {id && <input type="hidden" name="id" value={id} />}{gradeId && <input type="hidden" name="grade" value={gradeId} />}
                  <label htmlFor="sched-date" className="sr-only">תאריך</label>
                  <input id="sched-date" type="date" name="date" defaultValue={date} className={input + " !min-h-9 !w-auto !py-1 text-sm"} />
                  <button className={btnGhostSm}>הצגה</button>
                </GetForm>
                <Link href={params({ date: shift(1), edit: null })} className={btnGhostSm + " !px-2.5"} aria-label="היום הבא">‹</Link>
              </div>
            )}
          </div>

          {view === "class" ? (
            <div className="flex flex-col gap-2 border-t border-line pt-2.5">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="שכבה">
                <span className="me-1 text-xs font-semibold text-muted">שכבה</span>
                {GRADES.map((g) => (
                  <Link key={g.id} href={params({ grade: g.id, id: null, edit: null })} aria-current={gradeId === g.id ? "true" : undefined} className={chip(gradeId === g.id)}>{g.name}</Link>
                ))}
              </div>
              {gradeId && (
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="כיתה">
                  <span className="me-1 text-xs font-semibold text-muted">כיתה</span>
                  {CLASSES.filter((c) => c.gradeId === gradeId).map((c) => (
                    <Link key={c.id} href={params({ id: c.id, edit: null })} aria-current={id === c.id ? "page" : undefined} className={chip(id === c.id)}>{c.name}</Link>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2 border-t border-line pt-2.5">
              <GetForm className="flex gap-2" role="search">
                <input type="hidden" name="view" value={view} /><input type="hidden" name="mode" value={mode} /><input type="hidden" name="date" value={date} />
                <label htmlFor="entity-q" className="sr-only">חיפוש {VIEWS[view]}</label>
                <input id="entity-q" name="q" defaultValue={q} placeholder={`חיפוש ${VIEWS[view]} לפי שם`} className={input + " !min-h-9 max-w-xs !py-1 text-sm"} />
                <button className={btnGhostSm}>חיפוש</button>
              </GetForm>
              <div className="flex flex-wrap gap-1.5">
                {matches.map((m) => (
                  <Link key={m.id} href={params({ id: m.id, edit: null })} aria-current={id === m.id ? "page" : undefined} className={chip(id === m.id) + " !font-medium"}>{m.name}</Link>
                ))}
                {matches.length === 0 && <span className="text-sm text-muted">לא נמצאו תוצאות. נסו חלק מהשם.</span>}
              </div>
            </div>
          )}
        </section>

        {!id ? <Empty>בחרו {view === "class" ? "שכבה וכיתה" : VIEWS[view]} כדי לראות את המערכת.</Empty> : (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_23rem]">
            <div className="flex min-w-0 flex-col gap-2">
              {view === "class" && mode === "day" && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card px-3 py-2">
                  {dayEvents.length === 0 ? <span className="flex-1 text-sm text-muted">אין שיעורים נוספים או אירועים ביום הזה.</span> : (
                    <ul className="flex flex-1 flex-col gap-1">
                      {dayEvents.map((e) => (
                        <li key={e.id} className="flex flex-wrap items-center gap-2 text-sm">
                          <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${EVENT_KINDS[e.kind].cls}`}><span aria-hidden>{EVENT_KINDS[e.kind].icon}</span>{EVENT_KINDS[e.kind].text}</span>
                          <strong>{e.title}</strong><span dir={eventWhen(e) ? "ltr" : undefined} className="tnum inline-block text-muted">{eventWhen(e) || "כל היום"}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Link href={`/demo/admin/events?date=${date}&class=${id}#add`} className={btnGhostSm}>+ שיעור או אירוע</Link>
                </div>
              )}
              {mine.length === 0 ? <Empty>אין שיעורים להצגה.</Empty> : mode === "day" ? (
                <DragBoard date={date} rows={rows} editable={version !== undefined} />
              ) : (
                <div className="relative overflow-x-auto rounded-xl border border-line bg-card">
                  <table className="w-full min-w-[640px] border-collapse text-sm">
                    <caption className="sr-only">מערכת שבועית קבועה של {entityName}</caption>
                    <thead><tr className="bg-bg"><th scope="col" className="w-14 p-2 text-xs font-semibold text-muted">שעה</th>{DAYS.map((d) => <th key={d} scope="col" className="p-2 text-start font-semibold">{d}</th>)}</tr></thead>
                    <tbody>
                      {Array.from({ length: 10 }, (_, i) => i + 1).map((p) => (
                        <tr key={p} className="border-t border-line align-top">
                          <th scope="row" className="p-2 text-center"><div className="font-bold">{p}</div><div dir="ltr" className="tnum text-[11px] font-normal text-muted">{TIMES.get(p)?.split("–")[0]}</div></th>
                          {DAYS.map((_, d) => (
                            <td key={d} className="border-s border-line p-1">
                              {mine.filter((l) => l.day === d && l.period === p).map((l) => (
                                <Link key={l.lessonId} href={lessonHref(l)} aria-current={l.lessonId === editId ? "true" : undefined} className={`mb-0.5 block rounded-md border px-1.5 py-1 leading-tight transition-colors hover:border-primary ${l.lessonId === editId ? "border-primary ring-2 ring-primary" : "border-line bg-card"}`}>
                                  <strong>{l.subject}</strong>
                                  <span className="block text-xs text-muted">{view === "class" ? l.teacher : l.classNames.slice(0, 2).join(", ")}</span>
                                </Link>
                              ))}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {mode === "day" && <p className="text-xs text-muted">לחצו על שיעור כדי לטפל בו. במחשב אפשר גם לגרור שיעור לשעה אחרת.</p>}
            </div>
            <div className={`lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto ${edit ? "order-first lg:order-none" : "hidden lg:block"}`}>
              {edit ? (
                <PanelFocus closeHref={params({ edit: null, sub: null, pick: null, msg: null, err: null })} panelKey={`${edit.lessonId}-${sp.str("sub")}`}>
                  <EditPanel
                    db={db} lesson={edit} date={mode === "day" ? date : null} back={back} closeHref={params({ edit: null, sub: null })}
                    sameClassLessons={all.filter((l) => l.day === edit.day && l.classIds.some((c) => edit.classIds.includes(c)))}
                    teachers={teachersAll} rooms={roomsAll} times={TIMES}
                    showSub={sp.str("sub") === "1"} subQuery={sp.str("sq")} onlySubject={sp.str("ssub") === "1"} pick={sp.str("pick")}
                    versionState={version === "published" ? "published" : "draft"}
                  />
                </PanelFocus>
              ) : (
                <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">בחרו שיעור בלוח כדי לשבץ מחליף, לבטל, להעביר שעה או חדר, לנעול או להוסיף הערה.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </DemoShell>
  );
}
