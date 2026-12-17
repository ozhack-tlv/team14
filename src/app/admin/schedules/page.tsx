import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Badge, Card, Empty, Shell, Skeleton, btn, btnGhost, input } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatShort, isSchoolDay, nextSchoolDay, weekdayName } from "@/lib/dates";
import { adminNav } from "@/lib/nav";
import { boardLessons, type BoardLesson } from "@/lib/schedule/board";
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
    cells: mine.filter((l) => l.period === p).map((l) => ({
      lessonId: l.lessonId, subject: l.subject, status: l.status, note: l.note, locked: l.locked, href: lessonHref(l), selected: l.lessonId === editId,
      sub: view === "class" ? l.teacher ?? "ללא מורה" : view === "teacher" ? l.classNames.slice(0, 3).join(", ") + (l.classNames.length > 3 ? "…" : "") : `${l.teacher ?? ""} · ${l.classNames.slice(0, 2).join(", ")}`,
      room: l.room, original: l.originalPeriod,
    })),
  }));
  // cancelled lessons have no period: list them below the board
  const cancelled = mine.filter((l) => l.period === null);
  const entityName = !id ? "" : view === "class" ? ((classes as Row[]).find((c) => c.id === id)?.name as string) ?? ""
    : view === "teacher" ? ((teachersAll as Row[]).find((t) => t.id === id)?.name as string) ?? ""
    : view === "room" ? ((roomsAll as Row[]).find((r) => r.id === id)?.name as string) ?? ""
    : (((await sql`select name from study_groups where id = ${id}`) as Row[])[0]?.name as string) ?? "";
  const dateLabel = mode === "week" ? `${entityName} · מערכת שבועית קבועה` : `${entityName} · ${weekdayName(date)} · ${formatShort(date)}`;
  const stateBadge = mode === "week" ? { t: "מערכת קבועה, בלי שינויים חד-פעמיים", tone: "neutral" as const }
    : version === "published" ? { t: "✓ פורסם, התלמידים רואים", tone: "success" as const }
    : version === "draft" ? { t: "טיוטה, התלמידים עוד לא רואים", tone: "warn" as const }
    : { t: "מערכת קבועה, אין שינויים ליום הזה", tone: "neutral" as const };

  return (
    <Shell nav={adminNav} who={user.name} switchTo={{ href: "/teacher", label: "המערכת האישית שלי" }} wide>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">מערכות שעות</h1>
          </div>
        </div>

        {mode === "day" && version === "draft" && versionId && (() => {
          const pending = all.filter((l) => l.status !== "regular" || l.roomId !== l.originalRoomId).length;
          return (
            <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-warn/50 bg-warn-soft p-3">
              <p className="font-semibold text-warn">⚠ טרם פורסם לתלמידים: {pending} שינויים ב{weekdayName(date)} {formatShort(date)} שמורים בטיוטה. התלמידים עדיין רואים את המערכת הקודמת.</p>
              <form action={publish}>
                <input type="hidden" name="date" value={date} /><input type="hidden" name="version" value={versionId} />
                <input type="hidden" name="back" value={params({ msg: null, err: null })} />
                <button className={btn + " !min-h-10 px-4 py-1"}>פרסום לתלמידים עכשיו</button>
              </form>
            </div>
          );
        })()}
        {typeof sp.msg === "string" && (
          <p role="status" className="rounded-xl bg-success-soft p-3 font-medium text-success">
            ✓ {sp.msg} {mode === "day" && (version === "published" ? "השינוי גלוי לתלמידים כבר עכשיו." : "נשמר בטיוטה. התלמידים יראו אותו אחרי הפרסום.")}
          </p>
        )}
        {typeof sp.err === "string" && <p role="alert" className="rounded-xl bg-danger-soft p-3 font-medium text-danger">{sp.err}</p>}

        <Card className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {(Object.keys(VIEWS) as View[]).map((v) => (
              <Link key={v} href={`/admin/schedules?view=${v}&mode=${mode}&date=${date}`}
                className={`rounded-xl px-4 py-2 text-sm font-medium ${v === view ? "bg-primary text-white" : "border border-line hover:bg-bg"}`}>{VIEWS[v]}</Link>
            ))}
            <span className="mx-2 h-6 w-px bg-line" />
            <Link href={params({ mode: "day", edit: null })} className={`rounded-xl px-4 py-2 text-sm font-medium ${mode === "day" ? "bg-primary-soft text-primary" : "border border-line"}`}>תצוגה יומית</Link>
            <Link href={params({ mode: "week", edit: null })} className={`rounded-xl px-4 py-2 text-sm font-medium ${mode === "week" ? "bg-primary-soft text-primary" : "border border-line"}`}>תצוגה שבועית</Link>
            <form className="ms-auto flex items-center gap-2">
              <input type="hidden" name="view" value={view} /><input type="hidden" name="mode" value={mode} />
              {id && <input type="hidden" name="id" value={id} />}{gradeId && <input type="hidden" name="grade" value={gradeId} />}
              <label htmlFor="sched-date" className="sr-only">תאריך</label>
              <input id="sched-date" type="date" name="date" defaultValue={date} className={input + " py-1.5"} />
              <button className={btnGhost + " py-1.5"}>הצגה</button>
            </form>
          </div>

          {view === "class" ? (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(grades as Row[]).map((g) => (
                  <Link key={g.id as string} href={params({ grade: g.id as string, id: null, edit: null })}
                    className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${gradeId === g.id ? "bg-primary-soft text-primary" : "border border-line hover:bg-bg"}`}>שכבה {g.name as string}</Link>
                ))}
              </div>
              {gradeId && (
                <div className="flex flex-wrap gap-1.5">
                  {(classes as Row[]).filter((c) => c.grade_id === gradeId).map((c) => (
                    <Link key={c.id as string} href={params({ id: c.id as string, edit: null })}
                      className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${id === c.id ? "bg-primary text-white" : "border border-line hover:bg-bg"}`}>{c.name as string}</Link>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <form className="flex gap-2">
                <input type="hidden" name="view" value={view} /><input type="hidden" name="mode" value={mode} /><input type="hidden" name="date" value={date} />
                <label htmlFor="entity-q" className="sr-only">חיפוש {VIEWS[view]}</label>
                <input id="entity-q" name="q" defaultValue={q} placeholder={`חיפוש ${VIEWS[view]}`} className={input + " max-w-xs py-1.5"} />
                <button className={btnGhost + " py-1.5"}>חיפוש</button>
              </form>
              <div className="flex flex-wrap gap-1.5">
                {matches.map((m) => (
                  <Link key={m.id} href={params({ id: m.id, edit: null })} className={`rounded-lg px-3 py-1.5 text-sm ${id === m.id ? "bg-primary text-white" : "border border-line hover:bg-bg"}`}>{m.name}</Link>
                ))}
                {matches.length === 0 && <span className="text-sm text-muted">לא נמצאו תוצאות.</span>}
              </div>
            </div>
          )}
        </Card>

        {!id ? <Empty>בחרו {view === "class" ? "שכבה וכיתה" : VIEWS[view]} כדי לראות את המערכת.</Empty> : (
          <div className="grid items-start gap-4 lg:grid-cols-[1fr_22rem]">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">{dateLabel}</h2>
                <Badge tone={stateBadge.tone}>{stateBadge.t}</Badge>
              </div>
              {mine.length === 0 ? <Empty>אין שיעורים להצגה.</Empty> : mode === "day" ? (
                <>
                  <DragBoard date={date} rows={rows} editable={version !== undefined} />
                  {cancelled.length > 0 && (
                    <Card className="border-danger/30 bg-danger-soft">
                      <h3 className="mb-2 font-bold text-danger">שיעורים מבוטלים</h3>
                      <ul className="flex flex-col gap-1 text-sm">
                        {cancelled.map((l) => <li key={l.lessonId}><Link href={lessonHref(l)} className="hover:underline">{l.subject} · {l.classNames.slice(0, 3).join(", ")} (היה בשעה {l.originalPeriod})</Link></li>)}
                      </ul>
                    </Card>
                  )}
                </>
              ) : (
                <Card className="overflow-x-auto p-0">
                  <table className="w-full min-w-[640px] border-collapse text-sm">
                    <thead><tr className="bg-bg"><th className="w-12 p-2" />{DAYS.map((d) => <th key={d} className="p-2 text-start font-semibold text-muted">{d}</th>)}</tr></thead>
                    <tbody>
                      {Array.from({ length: 10 }, (_, i) => i + 1).map((p) => (
                        <tr key={p} className="border-t border-line align-middle">
                          <td className="p-2 text-center"><div className="font-bold text-primary">{p}</div><div dir="ltr" className="text-[10px] text-muted">{times.get(p)}</div></td>
                          {DAYS.map((_, d) => (
                            <td key={d} className="p-1">
                              {mine.filter((l) => l.day === d && l.period === p).map((l) => (
                                <Link key={l.lessonId} href={lessonHref(l)} className={`mb-0.5 block rounded-md border px-1.5 py-1 leading-tight hover:border-primary ${l.lessonId === editId ? "border-primary ring-2 ring-primary" : "border-line bg-card"}`}>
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
                </Card>
              )}
            </div>
            <div className={`lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto ${edit ? "order-first lg:order-none" : ""}`}>
              {edit ? (
                <EditPanel
                  lesson={edit} date={mode === "day" ? date : null} back={back} closeHref={params({ edit: null, sub: null })}
                  sameClassLessons={all.filter((l) => l.day === edit.day && l.classIds.some((c) => edit.classIds.includes(c)))}
                  teachers={(teachersAll as Row[]).map((t) => ({ id: t.id as string, name: t.name as string }))}
                  rooms={(roomsAll as Row[]).map((r) => ({ id: r.id as string, name: r.name as string }))}
                  times={times} showSub={sp.sub === "1"} subQuery={str(sp.sq)} onlySubject={sp.ssub === "1"} pick={str(sp.pick)}
                  versionState={version === "published" ? "published" : "draft"}
                />
              ) : (
                <Card><p className="text-sm text-muted">לחצו על שיעור כדי לערוך אותו: שינוי מורה, שיבוץ מחליף, חדר, שעה, ביטול, נעילה או הערה.{mode === "day" ? " במחשב אפשר גם לגרור שיעור לשעה אחרת." : ""}</p></Card>
              )}
            </div>
          </div>
        )}
      </div>
    </Shell>
  );
}
