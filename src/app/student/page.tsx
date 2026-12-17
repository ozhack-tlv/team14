import Link from "next/link";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { Badge, Card, DivisionBadge, Empty, Shell, Skeleton, btn, btnGhost } from "@/components/ui";
import { sql } from "@/lib/db";
import { addDays, currentOrNextSchoolDay, dayIndex, formatDate, formatShort, formatStamp, isSchoolDay, nextSchoolDay, todayIL, weekdayName } from "@/lib/dates";
import { classDay, type DayLesson } from "@/lib/schedule/run";
import { chooseClass, saveGroups } from "./actions";

export default function StudentPage({ searchParams }: PageProps<"/student">) {
  return (
    <Suspense fallback={<Shell><Skeleton /></Shell>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

type Row = Record<string, unknown>;
const nowIL = () => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());

async function Content({ searchParams }: { searchParams: PageProps<"/student">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const store = await cookies();
  const classId = store.get("sf_class")?.value;
  const [cls] = classId
    ? await sql`select c.id, c.name, g.division_id from classes c join grades g on g.id = c.grade_id where c.id = ${classId}`
    : [];
  if (!cls || sp.change) return <Picker grade={typeof sp.grade === "string" ? sp.grade : undefined} hasClass={!!cls} />;

  const selected = new Set((store.get("sf_groups")?.value ?? "").split(",").filter(Boolean));
  const todayReal = todayIL();
  const today = currentOrNextSchoolDay();
  const next = nextSchoolDay();
  const isWeek = sp.d === "week";
  const isEvents = sp.d === "events";
  const asked = typeof sp.day === "string" ? sp.day : typeof sp.week === "string" ? sp.week : "";
  const askedValid = /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked));
  // A requested date is shown as-is. A Saturday (or a malformed date) gets an explicit message, never another day silently.
  const badDate = asked && (!askedValid || !isSchoolDay(asked)) ? asked : "";
  const picked = askedValid && isSchoolDay(asked) ? asked : sp.d === "next" ? next : today;
  const base = badDate && askedValid ? asked : picked;
  const weekStart = addDays(base, -dayIndex(base));
  const weekDates = Array.from({ length: 6 }, (_, i) => addDays(weekStart, i));
  const groupRows = (await sql`
    select g.id, g.name, g.kind, s.name as subject, t.full_name as teacher
    from study_groups g join study_group_classes sc on sc.group_id = g.id and sc.class_id = ${cls.id as string}
    left join subjects s on s.id = g.subject_id left join teachers t on t.id = g.teacher_id
    where g.kind <> 'whole_class' order by g.kind, s.name, t.full_name`) as Row[];
  const slots = (await sql`select period, starts, ends from bell_times`) as Row[];
  const time = new Map(slots.map((s) => [s.period as number, s]));

  const dates = isEvents || badDate ? [] : isWeek ? weekDates : [picked];
  const events = isEvents
    ? ((await sql`select distinct date::text as date, tab, text, period_from, period_to from change_notices
        where class_id = ${cls.id as string} and tab in ('exams','events') and date >= ${today}::date and date < ${addDays(today, 14)}::date
        order by date, period_from nulls first, text`) as Row[])
    : [];
  const days = await Promise.all(dates.map(async (date) => ({ date, ...(await classDay(cls.id as string, date, dayIndex(date))) })));
  const [pub] = !isWeek && !isEvents && !badDate
    ? ((await sql`select published_at from schedule_versions where date = ${picked} and status = 'published' order by id desc limit 1`) as Row[])
    : [];
  const futureUnpublished = !isWeek && !isEvents && !badDate && picked >= todayReal && !pub;

  const names = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳"];
  const tab = (on: boolean) => `flex min-h-12 flex-1 flex-col items-center justify-center rounded-xl px-1 text-sm font-semibold transition ${on ? "bg-card text-primary shadow-sm" : "text-fg/70 hover:text-primary"}`;
  return (
    <Shell>
      <div className="mx-auto flex max-w-xl flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="text-3xl font-bold">{cls.name as string}</h1>
            <DivisionBadge id={cls.division_id as "middle" | "high"} />
          </div>
          <div className="flex shrink-0 gap-1.5 text-sm">
            <Link href="/student?d=events" aria-current={isEvents ? "page" : undefined} className={(isEvents ? btn : btnGhost) + " !min-h-10 whitespace-nowrap px-3 py-1"}>אירועי הערכה</Link>
            <Link href="/student?change=1" className={btnGhost + " !min-h-10 whitespace-nowrap px-3 py-1"}>החלפת כיתה</Link>
          </div>
        </div>
        {groupRows.length > 0 && (
          <details className="group rounded-xl border border-line bg-card">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 font-semibold text-primary">
              <span>{selected.size ? `המגמות שלי (${selected.size})` : "+ הוספת מגמות והקבצות"}</span>
              <span className="text-xs font-normal text-muted">לא חובה</span>
            </summary>
            <form action={saveGroups} className="flex flex-col gap-2 border-t border-line p-3">
              <p className="text-sm text-muted">סמנו את המגמות וההקבצות שלכם כדי לראות רק אותן. בלי בחירה מוצגות כל הקבוצות.</p>
              <div className="flex max-h-56 flex-col gap-0.5 overflow-y-auto">
                {groupRows.map((g) => (
                  <label key={g.id as string} className="flex items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-bg">
                    <input type="checkbox" name="g" value={g.id as string} defaultChecked={selected.has(g.id as string)} className="mt-1.5 size-4" />
                    <span><strong>{(g.subject as string) ?? g.name}</strong> <span className="text-sm text-muted">{g.teacher as string}</span></span>
                  </label>
                ))}
              </div>
              <button className={btn}>שמירה</button>
            </form>
          </details>
        )}
        <nav aria-label="מעבר מהיר" className="flex gap-1 rounded-2xl bg-line/50 p-1">
          {isSchoolDay(todayReal) && dayIndex(todayReal) <= 4 && <Link href={`/student?day=${todayReal}`} aria-current={!isWeek && !isEvents && picked === todayReal ? "page" : undefined} className={tab(!isWeek && !isEvents && picked === todayReal)}>היום</Link>}
          <Link href={`/student?day=${next}`} aria-current={!isWeek && !isEvents && picked === next ? "page" : undefined} className={tab(!isWeek && !isEvents && picked === next)}>יום הלימודים הבא</Link>
          <Link href={`/student?d=week&week=${weekStart}`} aria-current={isWeek ? "page" : undefined} className={tab(isWeek)}>שבוע</Link>
        </nav>
        <div className="flex items-center gap-1">
          <Link href={`/student?${isWeek ? "d=week&week" : "day"}=${addDays(weekStart, -7)}`} className={btnGhost + " !min-h-10 shrink-0 px-2.5 py-1 text-sm"} aria-label="השבוע הקודם">‹ קודם</Link>
          <nav aria-label="ימי השבוע" className="flex flex-1 gap-1">
            {weekDates.map((d, i) => (
              <Link key={d} href={`/student?day=${d}`} aria-current={!isWeek && !isEvents && d === picked ? "page" : undefined}
                aria-label={`${weekdayName(d)} ${formatShort(d)}`}
                className={`flex min-h-10 flex-1 flex-col items-center justify-center rounded-lg text-xs font-semibold ${!isWeek && !isEvents && d === picked ? "bg-primary text-white" : "border border-line bg-card hover:border-primary"}`}>
                <span>{names[i]}</span>
                <span className="font-normal opacity-80">{d === todayReal ? "היום" : `${d.slice(8, 10)}.${d.slice(5, 7)}`}</span>
              </Link>
            ))}
          </nav>
          <Link href={`/student?${isWeek ? "d=week&week" : "day"}=${addDays(weekStart, 7)}`} className={btnGhost + " !min-h-10 shrink-0 px-2.5 py-1 text-sm"} aria-label="השבוע הבא">הבא ›</Link>
        </div>
        {badDate && (
          <p role="alert" className="rounded-xl bg-warn-soft p-3 text-sm font-medium text-warn">
            {askedValid ? `ב${weekdayName(badDate)} ${formatShort(badDate)} אין לימודים.` : "התאריך בקישור לא תקין."} בחרו יום מהשבוע למעלה.
          </p>
        )}
        {!isWeek && !isEvents && !badDate && (
          <div>
            <h2 className="text-xl font-bold">{weekdayName(picked)} · {formatShort(picked)}</h2>
            <p className="text-sm text-muted">
              {pub ? `מערכת מעודכנת, פורסמה ${formatStamp(pub.published_at as string)}.`
                : futureUnpublished ? null : "המערכת הקבועה."}
            </p>
          </div>
        )}
        {isWeek && <h2 className="text-xl font-bold">השבוע {formatShort(weekDates[0])}–{formatShort(weekDates[5])}</h2>}
        {futureUnpublished && (
          <p role="status" className="rounded-xl bg-warn-soft p-3 text-sm font-medium text-warn">
            העדכונים ליום הזה טרם פורסמו, ולכן מוצגת המערכת הקבועה.{picked === next && nowIL() < "21:30" ? " הפרסום מתוכנן להיום ב-21:30." : ""}
          </p>
        )}
        {isEvents ? <EventsList items={events} /> : isWeek ? <WeekGrid days={days} names={names} selected={selected} /> : days.map((d) => <DayCard key={d.date} {...d} time={time} selected={selected} showDate={false} />)}
      </div>
    </Shell>
  );
}

function DayCard({ date, lessons, external, time, selected, showDate }: {
  date: string; lessons: DayLesson[]; external: { period: number; subject: string }[]; time: Map<number, Row>; selected: Set<string>; showDate: boolean;
}) {
  // Parallel groups: if the student picked their groups, hide the sibling groups they don't attend.
  const active = lessons.filter((l) => l.status !== "cancelled" && l.period !== null);
  const byPeriod = new Map<number, DayLesson[]>();
  for (const l of active) (byPeriod.get(l.period!) ?? byPeriod.set(l.period!, []).get(l.period!)!).push(l);
  for (const [p, here] of byPeriod) {
    if (!selected.size) break;
    const mine = here.filter((l) => l.groupId && selected.has(l.groupId));
    if (mine.length) byPeriod.set(p, [...mine, ...here.filter((l) => l.kind === "whole_class" && !mine.includes(l))]);
  }
  const cancelled = lessons.filter((l) => l.status === "cancelled");
  const periods = [...new Set([...byPeriod.keys(), ...external.map((e) => e.period)])].filter((p) => p >= 1).sort((a, b) => a - b);
  const start = periods.length ? (time.get(periods[0])?.starts as string) : null;
  const end = periods.length ? (time.get(periods[periods.length - 1])?.ends as string) : null;
  const changes = lessons.filter((l) => l.status !== "regular").length;

  return (
    <Card className="flex flex-col gap-2 !p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-bold">{showDate ? formatDate(date) : "המערכת"}</h2>
        {periods.length > 0 && (
          <p className="text-sm text-muted">
            <span dir="ltr" className="inline-block">{start}–{end}</span>
            {changes > 0 && <> · <Badge tone="primary">{changes} שינויים</Badge></>}
          </p>
        )}
      </div>
      {periods.length === 0 ? <Empty>אין לימודים ביום הזה.</Empty> : (
        <ul className="divide-y divide-line">
          {periods.map((p) => {
            const here = byPeriod.get(p) ?? [];
            const ext = external.filter((e) => e.period === p);
            return (
              <li key={p} className={`flex items-center gap-3 px-2 py-2 ${here.some((l) => l.status !== "regular") ? "border-s-4 border-primary bg-primary-soft" : ""}`}>
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary-soft font-bold text-primary">{p}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-col gap-1.5">
                    {(here.length > 3 ? here.slice(0, 2) : here).map((l, i) => (
                      <p key={i} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-semibold">{l.subject}</span>
                        {l.teacher && <span className="text-sm text-muted">{l.teacher}</span>}
                        {l.room && <span className="text-xs text-muted">· {l.room}</span>}
                        {l.status === "moved" && <Badge tone="primary">{p < l.originalPeriod ? "הוקדם" : "נדחה"} משעה {l.originalPeriod}</Badge>}
                        {l.status === "substitute" && <Badge tone="warn">מילוי מקום</Badge>}
                        {l.note && <span className="text-xs text-muted">({l.note})</span>}
                      </p>
                    ))}
                    {here.length > 3 && (
                      <details className="text-sm">
                        <summary className="cursor-pointer font-medium text-primary">עוד {here.length - 2} קבוצות מקבילות</summary>
                        <div className="mt-1 flex flex-col gap-1">
                          {here.slice(2).map((l, i) => (
                            <p key={i} className="flex flex-wrap items-center gap-x-2"><span className="font-semibold">{l.subject}</span>{l.teacher && <span className="text-muted">{l.teacher}</span>}{l.room && <span className="text-xs text-muted">· {l.room}</span>}</p>
                          ))}
                        </div>
                      </details>
                    )}
                    {ext.map((e, i) => <p key={`e${i}`} className="text-sm text-muted">{e.subject} · מחוץ למערכת (חמד״ע)</p>)}
                  </div>
                </div>
                <span dir="ltr" className="shrink-0 text-xs text-muted">{time.get(p)?.starts as string}–{time.get(p)?.ends as string}</span>
              </li>
            );
          })}
        </ul>
      )}
      {cancelled.length > 0 && (
        <div className="rounded-xl bg-danger-soft p-3">
          <h3 className="mb-1 text-sm font-bold text-danger">שיעורים שבוטלו</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {cancelled.map((l, i) => (
              <li key={i}><Badge tone="danger">בוטל</Badge> <span className="line-through">{l.subject}</span> <span className="text-muted">(שעה {l.originalPeriod})</span></li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function EventsList({ items }: { items: Row[] }) {
  if (!items.length) return <Card><Empty>אין מבחנים או אירועים בשבועיים הקרובים.</Empty></Card>;
  const dates = [...new Set(items.map((i) => i.date as string))];
  return (
    <Card className="flex flex-col gap-3 !p-3">
      <h2 className="font-bold">מבחנים ואירועים בשבועיים הקרובים</h2>
      {dates.map((d) => (
        <section key={d}>
          <h3 className="mb-1 text-sm font-bold text-primary">{formatDate(d)}</h3>
          <ul className="divide-y divide-line">
            {items.filter((i) => i.date === d).map((i, k) => (
              <li key={k} className="flex flex-wrap items-center gap-2 py-1.5">
                <Badge tone={i.tab === "exams" ? "warn" : "primary"}>{i.tab === "exams" ? "מבחן" : "אירוע"}</Badge>
                <span>{(i.text as string).replace(/^\d{1,2}\.\d{1,2}\.\d{4},\s*/, "").replace(/\s*\$/, "")}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Card>
  );
}

function WeekGrid({ days, names, selected }: { days: ({ date: string } & Awaited<ReturnType<typeof classDay>>)[]; names: string[]; selected: Set<string> }) {
  const cell = (d: (typeof days)[number], p: number) => {
    const here = d.lessons.filter((l) => l.status !== "cancelled" && l.period === p);
    const mine = selected.size ? here.filter((l) => !l.groupId || selected.has(l.groupId)) : here;
    const list = mine.length ? mine : here;
    const ext = d.external.filter((e) => e.period === p);
    const all = [...list.map((l) => ({ t: l.subject, c: l.status !== "regular" })), ...ext.map((e) => ({ t: e.subject, c: false }))];
    const uniq = all.filter((x, i) => all.findIndex((y) => y.t === x.t) === i);
    return uniq;
  };
  const periods = [...new Set(days.flatMap((d) => [...d.lessons.map((l) => l.period), ...d.external.map((e) => e.period)]))].filter((p): p is number => p !== null && p >= 1).sort((a, b) => a - b);
  return (
    <Card className="!p-2">
      <table className="w-full table-fixed border-collapse text-center text-[11px] leading-tight sm:text-sm">
        <thead><tr><th className="w-6" />{days.map((d, i) => <th key={d.date} className="pb-1 font-bold text-primary">{names[i]}</th>)}</tr></thead>
        <tbody>
          {periods.map((p) => (
            <tr key={p} className="border-t border-line">
              <th className="py-1 font-bold text-muted">{p}</th>
              {days.map((d) => (
                <td key={d.date} className="px-0.5 py-1 align-top">
                  {(() => {
                    const all = cell(d, p);
                    const show = all.length > 2 ? all.slice(0, 1) : all;
                    return (
                      <>
                        {show.map((x, i) => <div key={i} className={x.c ? "rounded bg-primary-soft font-semibold text-primary" : ""}>{x.t}</div>)}
                        {all.length > 2 && (
                          <details>
                            <summary className="cursor-pointer list-none text-primary underline">+{all.length - 1} מקבילים</summary>
                            {all.slice(1).map((x, i) => <div key={i} className={x.c ? "rounded bg-primary-soft font-semibold text-primary" : ""}>{x.t}</div>)}
                          </details>
                        )}
                      </>
                    );
                  })()}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

async function Picker({ grade, hasClass }: { grade?: string; hasClass: boolean }) {
  const grades = (await sql`select id, name, division_id from grades order by grade_order`) as Row[];
  const classes = grade ? ((await sql`select id, name from classes where grade_id = ${grade} order by class_number`) as Row[]) : [];
  return (
    <Shell>
      <div className="mx-auto flex max-w-xl flex-col gap-6">
        <div>
          <h1 className="text-3xl font-bold">איזו כיתה?</h1>
          <p className="text-muted">הבחירה נשמרת במכשיר שלך, ובפעם הבאה תגיעו ישר למערכת.</p>
        </div>
        <Card className="flex flex-col gap-3">
          <h2 className="font-bold">1. שכבה</h2>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {grades.map((g) => (
              <Link key={g.id as string} href={`/student?change=1&grade=${g.id}`}
                className={`rounded-xl border px-3 py-3 text-center text-lg font-bold ${grade === g.id ? "border-primary bg-primary-soft text-primary" : "border-line hover:bg-bg"}`}>
                {g.name as string}
              </Link>
            ))}
          </div>
        </Card>
        {grade && (
          <Card className="flex flex-col gap-3">
            <h2 className="font-bold">2. כיתה</h2>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {classes.map((c) => (
                <form key={c.id as string} action={chooseClass}>
                  <input type="hidden" name="classId" value={c.id as string} />
                  <button className={btn + " w-full"}>{c.name as string}</button>
                </form>
              ))}
            </div>
          </Card>
        )}
        {hasClass && <Link href="/student" className={btnGhost + " w-fit"}>חזרה למערכת שלי</Link>}
      </div>
    </Shell>
  );
}
