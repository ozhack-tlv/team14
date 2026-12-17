import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Empty, Notice, Shell, Skeleton, StateTag, btnGhostSm, btnSm, input } from "@/components/ui";
import { PanelFocus } from "@/components/PanelFocus";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { addDays, formatShort, isSchoolDay, nextSchoolDay, weekdayName } from "@/lib/dates";
import { adminNav } from "@/lib/nav";
import { boardLessons, type BoardLesson } from "@/lib/schedule/board";
import { classEvents } from "@/lib/events";
import { EVENT_KINDS, eventWhen } from "@/lib/eventKinds";
import { DragBoard, type PeriodRow } from "./DragBoard";
import { EditPanel } from "./EditPanel";
import { publish } from "../actions";

export default function SchedulesPage({ searchParams }: PageProps<"/admin/schedules">) {
  return (
    <Suspense fallback={<Shell nav={adminNav} wide><Skeleton /></Shell>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

type Row = Record<string, unknown>;
const VIEWS = { class: "כיתה", teacher: "מורה", room: "חדר", group: "מגמה / הקבצה" } as const;
type View = keyof typeof VIEWS;
const DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי"];
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

async function Content({ searchParams }: { searchParams: PageProps<"/admin/schedules">["searchParams"] }) {
  await connection();
  const user = await requireAdmin();
  const sp = await searchParams;
  const view: View = (Object.keys(VIEWS) as View[]).includes(str(sp.view) as View) ? (str(sp.view) as View) : "class";
  const mode = sp.mode === "week" ? "week" : "day";
  const dateRaw = str(sp.date);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) && isSchoolDay(dateRaw) ? dateRaw : nextSchoolDay();
  const id = str(sp.id);
  const q = str(sp.q).trim();
  const editId = str(sp.edit);

  // entity picker data
  const [grades, classes, bells, teachersAll, roomsAll] = await Promise.all([
    sql`select id, name from grades order by grade_order`,
    sql`select c.id, c.name, c.grade_id from classes c order by c.class_number`,
    sql`select period, starts, ends from bell_times`,
    sql`select id, full_name as name from teachers where active order by full_name`,
    sql`select id, name from rooms order by name`,
  ]);
  const times = new Map((bells as Row[]).map((b) => [b.period as number, `${b.starts}–${b.ends}`]));
  const gradeId = str(sp.grade) || ((classes as Row[]).find((c) => c.id === id)?.grade_id as string) || "";
  let matches: { id: string; name: string }[] = [];
  if (view === "teacher") matches = (teachersAll as Row[]).filter((t) => !q || (t.name as string).includes(q)).slice(0, 18).map((t) => ({ id: t.id as string, name: t.name as string }));
  if (view === "room") matches = (roomsAll as Row[]).filter((r) => !q || (r.name as string).includes(q)).slice(0, 18).map((r) => ({ id: r.id as string, name: r.name as string }));
  if (view === "group") matches = ((await sql`select id, name from study_groups where kind <> 'whole_class' and (${q} = '' or name ilike ${"%" + q + "%"}) order by name limit 18`) as Row[]).map((g) => ({ id: g.id as string, name: g.name as string }));

  const { lessons: all, version, versionId } = await boardLessons(mode === "week" ? { week: true } : { date });
  const mine = !id ? [] : all.filter((l) =>
    view === "class" ? l.classIds.includes(id)
    : view === "teacher" ? l.teacherId === id || l.originalTeacherId === id
    : view === "room" ? l.roomId === id
    : l.groupId === id);

  const params = (extra: Record<string, string | null>) => {
    const u = new URLSearchParams({ view, mode, date, ...(id ? { id } : {}), ...(gradeId ? { grade: gradeId } : {}), ...(q ? { q } : {}) });
    for (const [k, v] of Object.entries(extra)) v === null ? u.delete(k) : u.set(k, v);
    return `/admin/schedules?${u.toString()}`;
  };
  const edit = editId ? all.find((l) => l.lessonId === editId) : undefined;
  const backParams = new URLSearchParams({ view, mode, date, ...(id ? { id } : {}), ...(gradeId ? { grade: gradeId } : {}), ...(editId ? { edit: editId } : {}) });
  const back = `/admin/schedules?${backParams.toString()}`;
  const lessonHref = (l: BoardLesson) => params({ edit: l.lessonId, sub: null, msg: null, err: null });

  // ---- day rows ----
  const maxP = Math.max(8, ...mine.map((l) => Math.max(l.originalPeriod, l.period ?? 0)));
  const rows: PeriodRow[] = Array.from({ length: maxP }, (_, i) => i + 1).map((p) => ({
    period: p, time: times.get(p) ?? "",
    // a cancelled lesson stays in its original period, in red (same as the student sees it)
    cells: mine.filter((l) => l.period === p || (l.period === null && l.originalPeriod === p)).map((l) => ({
      lessonId: l.lessonId, subject: l.subject, status: l.status, note: l.note, locked: l.locked, href: lessonHref(l), selected: l.lessonId === editId,
      roomChanged: l.period !== null && l.roomId !== l.originalRoomId,
      draft: version === "draft" && (l.status !== "regular" || l.roomId !== l.originalRoomId),
      sub: view === "class" ? l.teacher ?? "ללא מורה" : view === "teacher" ? l.classNames.slice(0, 3).join(", ") + (l.classNames.length > 3 ? "…" : "") : `${l.teacher ?? ""}, ${l.classNames.slice(0, 2).join(", ")}`,
      room: l.room, original: l.originalPeriod,
    })),
  }));
  const entityName = !id ? "" : view === "class" ? ((classes as Row[]).find((c) => c.id === id)?.name as string) ?? ""
    : view === "teacher" ? ((teachersAll as Row[]).find((t) => t.id === id)?.name as string) ?? ""
    : view === "room" ? ((roomsAll as Row[]).find((r) => r.id === id)?.name as string) ?? ""
    : (((await sql`select name from study_groups where id = ${id}`) as Row[])[0]?.name as string) ?? "";
  const dayEvents = view === "class" && mode === "day" && id && gradeId ? await classEvents(id, gradeId, [date]) : [];
  const shift = (dir: 1 | -1) => { let d = addDays(date, dir); while (!isSchoolDay(d)) d = addDays(d, dir); return d; };
  const state = mode === "week" ? <StateTag state="regular" text="מערכת קבועה" />
    : version === "published" ? <StateTag state="published" text="פורסם, התלמידים רואים" />
    : version === "draft" ? <StateTag state="draft" text="טיוטה, התלמידים עוד לא רואים" />
    : <StateTag state="regular" text="מערכת קבועה, אין שינויים" />;
  const seg = (on: boolean) => `rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${on ? "bg-card text-primary shadow-[0_0_0_1px_var(--color-line)]" : "text-muted hover:text-fg"}`;
  const chip = (on: boolean) => `rounded-md border px-2.5 py-1 text-sm font-semibold transition-colors ${on ? "border-primary bg-primary text-white" : "border-line bg-card hover:border-primary hover:text-primary"}`;
  const pendingCount = all.filter((l) => l.status !== "regular" || l.roomId !== l.originalRoomId).length;

  return (
    <Shell nav={adminNav} who={user.name} switchTo={{ href: "/teacher", label: "המערכת האישית שלי" }} wide>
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
            <form action={publish}>
              <input type="hidden" name="date" value={date} /><input type="hidden" name="version" value={versionId} />
              <input type="hidden" name="back" value={params({ msg: null, err: null })} />
              <button className={btnSm}>פרסום לתלמידים עכשיו</button>
            </form>
          </div>
        )}
        {typeof sp.msg === "string" && (
          <Notice tone="success">{sp.msg} {mode === "day" && (version === "published" ? "השינוי גלוי לתלמידים כבר עכשיו." : "נשמר בטיוטה. התלמידים יראו אותו אחרי הפרסום.")}</Notice>
        )}
        {typeof sp.err === "string" && <Notice tone="danger">{sp.err}</Notice>}

        {/* Toolbar: what to show, which day */}
        <section aria-label="בחירת מערכת" className="flex flex-col gap-2.5 rounded-xl border border-line bg-card p-3">
          <div className="flex flex-wrap items-center gap-2">
            <nav aria-label="סוג מערכת" className="flex flex-wrap rounded-lg border border-line bg-bg p-0.5">
              {(Object.keys(VIEWS) as View[]).map((v) => (
                <Link key={v} href={`/admin/schedules?view=${v}&mode=${mode}&date=${date}`} aria-current={v === view ? "page" : undefined} className={seg(v === view)}>{VIEWS[v]}</Link>
              ))}
            </nav>
            <nav aria-label="יומית או שבועית" className="flex rounded-lg border border-line bg-bg p-0.5">
              <Link href={params({ mode: "day", edit: null })} aria-current={mode === "day" ? "page" : undefined} className={seg(mode === "day")}>יום</Link>
              <Link href={params({ mode: "week", edit: null })} aria-current={mode === "week" ? "page" : undefined} className={seg(mode === "week")}>שבוע קבוע</Link>
            </nav>
            {mode === "day" && (
              <div className="flex items-center gap-1 sm:ms-auto">
                <Link href={params({ date: shift(-1), edit: null })} className={btnGhostSm + " !px-2.5"} aria-label="היום הקודם">›</Link>
                <form className="flex items-center gap-1">
                  <input type="hidden" name="view" value={view} /><input type="hidden" name="mode" value={mode} />
                  {id && <input type="hidden" name="id" value={id} />}{gradeId && <input type="hidden" name="grade" value={gradeId} />}
                  <label htmlFor="sched-date" className="sr-only">תאריך</label>
                  <input id="sched-date" type="date" name="date" defaultValue={date} className={input + " !min-h-9 !w-auto !py-1 text-sm"} />
                  <button className={btnGhostSm}>הצגה</button>
                </form>
                <Link href={params({ date: shift(1), edit: null })} className={btnGhostSm + " !px-2.5"} aria-label="היום הבא">‹</Link>
              </div>
            )}
          </div>

          {view === "class" ? (
            <div className="flex flex-col gap-2 border-t border-line pt-2.5">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="שכבה">
                <span className="me-1 text-xs font-semibold text-muted">שכבה</span>
                {(grades as Row[]).map((g) => (
                  <Link key={g.id as string} href={params({ grade: g.id as string, id: null, edit: null })} aria-current={gradeId === g.id ? "true" : undefined} className={chip(gradeId === g.id)}>{g.name as string}</Link>
                ))}
              </div>
              {gradeId && (
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="כיתה">
                  <span className="me-1 text-xs font-semibold text-muted">כיתה</span>
                  {(classes as Row[]).filter((c) => c.grade_id === gradeId).map((c) => (
                    <Link key={c.id as string} href={params({ id: c.id as string, edit: null })} aria-current={id === c.id ? "page" : undefined} className={chip(id === c.id)}>{c.name as string}</Link>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2 border-t border-line pt-2.5">
              <form className="flex gap-2" role="search">
                <input type="hidden" name="view" value={view} /><input type="hidden" name="mode" value={mode} /><input type="hidden" name="date" value={date} />
                <label htmlFor="entity-q" className="sr-only">חיפוש {VIEWS[view]}</label>
                <input id="entity-q" name="q" defaultValue={q} placeholder={`חיפוש ${VIEWS[view]} לפי שם`} className={input + " !min-h-9 max-w-xs !py-1 text-sm"} />
                <button className={btnGhostSm}>חיפוש</button>
              </form>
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
                  <Link href={`/admin/events?date=${date}&class=${id}#add`} className={btnGhostSm}>+ שיעור או אירוע</Link>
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
                          <th scope="row" className="p-2 text-center"><div className="font-bold">{p}</div><div dir="ltr" className="tnum text-[11px] font-normal text-muted">{times.get(p)?.split("–")[0]}</div></th>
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
                <PanelFocus closeHref={params({ edit: null, sub: null, pick: null, msg: null, err: null })} panelKey={`${edit.lessonId}-${sp.sub ?? ""}`}>
                  <EditPanel
                    lesson={edit} date={mode === "day" ? date : null} back={back} closeHref={params({ edit: null, sub: null })}
                    sameClassLessons={all.filter((l) => l.day === edit.day && l.classIds.some((c) => edit.classIds.includes(c)))}
                    teachers={(teachersAll as Row[]).map((t) => ({ id: t.id as string, name: t.name as string }))}
                    rooms={(roomsAll as Row[]).map((r) => ({ id: r.id as string, name: r.name as string }))}
                    times={times} showSub={sp.sub === "1"} subQuery={str(sp.sq)} onlySubject={sp.ssub === "1"} pick={str(sp.pick)}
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
    </Shell>
  );
}
