import Link from "next/link";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { Badge, DivisionBadge, Empty, Notice, Shell, Skeleton, btn, btnGhostSm } from "@/components/ui";
import { sql } from "@/lib/db";
import { addDays, currentOrNextSchoolDay, dayIndex, formatDate, formatShort, formatStamp, isSchoolDay, nextSchoolDay, todayIL, weekdayName } from "@/lib/dates";
import { classDay } from "@/lib/schedule/run";
import { AutoRefresh } from "@/components/AutoRefresh";
import { DayView, WeekView } from "@/components/Timetable";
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
  const dayMode = !isWeek && !isEvents;
  const tab = (on: boolean) => `flex min-h-10 flex-1 items-center whitespace-nowrap justify-center rounded-md px-2 text-sm font-semibold transition-colors ${on ? "bg-card text-primary shadow-[0_0_0_1px_var(--color-line)]" : "text-muted hover:text-fg"}`;
  const showToday = isSchoolDay(todayReal) && dayIndex(todayReal) <= 4;
  return (
    <Shell>
      <AutoRefresh seconds={60} />
      <div className="mx-auto flex max-w-2xl flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1 className="text-3xl font-bold">{cls.name as string}</h1>
            <DivisionBadge id={cls.division_id as "middle" | "high"} />
          </div>
          <Link href="/student?change=1" className={btnGhostSm + " shrink-0"}>החלפת כיתה</Link>
        </div>

        <nav aria-label="מה להציג" className="flex gap-0.5 rounded-lg border border-line bg-bg p-0.5">
          {showToday && <Link href={`/student?day=${todayReal}`} aria-current={dayMode && picked === todayReal ? "page" : undefined} className={tab(dayMode && picked === todayReal)}>היום</Link>}
          <Link href={`/student?day=${next}`} aria-current={dayMode && picked === next ? "page" : undefined} className={tab(dayMode && picked === next)}>{next === addDays(todayReal, 1) ? "מחר" : weekdayName(next)}</Link>
          <Link href={`/student?d=week&week=${weekStart}`} aria-current={isWeek ? "page" : undefined} className={tab(isWeek)}>שבוע</Link>
          <Link href="/student?d=events" aria-current={isEvents ? "page" : undefined} className={tab(isEvents)}>מבחנים</Link>
        </nav>

        {!isEvents && (
          <div className="flex items-stretch gap-1">
            <Link href={`/student?${isWeek ? "d=week&week" : "day"}=${addDays(weekStart, -7)}`} className="grid w-9 shrink-0 place-items-center rounded-md text-lg text-muted hover:bg-card hover:text-primary" aria-label="השבוע הקודם">›</Link>
            <nav aria-label="ימי השבוע" className="grid flex-1 grid-cols-6 gap-1">
              {weekDates.map((d, i) => {
                const on = dayMode && d === picked;
                return (
                  <Link key={d} href={`/student?day=${d}`} aria-current={on ? "page" : undefined} aria-label={`${weekdayName(d)} ${formatShort(d)}`}
                    className={`flex min-h-11 flex-col items-center justify-center rounded-md text-sm leading-tight transition-colors ${on ? "bg-primary text-white" : "bg-card text-fg hover:bg-primary-soft"} ${d === todayReal && !on ? "ring-1 ring-primary" : ""}`}>
                    <span className="font-bold">{names[i]}</span>
                    <span className={`tnum text-xs ${on ? "text-white/85" : "text-muted"}`}>{d === todayReal ? "היום" : `${d.slice(8, 10)}.${d.slice(5, 7)}`}</span>
                  </Link>
                );
              })}
            </nav>
            <Link href={`/student?${isWeek ? "d=week&week" : "day"}=${addDays(weekStart, 7)}`} className="grid w-9 shrink-0 place-items-center rounded-md text-lg text-muted hover:bg-card hover:text-primary" aria-label="השבוע הבא">‹</Link>
          </div>
        )}

        {badDate && (
          <Notice tone="warn">{askedValid ? `ב${weekdayName(badDate)} ${formatShort(badDate)} אין לימודים.` : "התאריך בקישור לא תקין."} בחרו יום מהשבוע.</Notice>
        )}
        {futureUnpublished && (
          <Notice tone="warn">העדכונים ליום הזה עוד לא פורסמו, לכן מוצגת המערכת הקבועה.{picked === next && nowIL() < "21:30" ? " הפרסום מתוכנן להיום ב־21:30." : ""}</Notice>
        )}

        {isEvents ? <EventsList items={events} />
          : isWeek ? <WeekView days={days} names={names} selected={selected} time={time} weekDates={weekDates} />
          : days.map((d) => <DayView key={d.date} {...d} time={time} selected={selected} published={pub ? formatStamp(pub.published_at as string) : null} />)}

        {groupRows.length > 0 && !isEvents && (
          <details className="rounded-lg border border-line bg-card">
            <summary className="disclose min-h-11 px-4 text-sm font-semibold">
              {selected.size ? `המגמות וההקבצות שלי (${selected.size})` : "בחירת מגמות והקבצות"}
              <span className="hidden text-xs font-normal text-muted sm:inline">{selected.size ? "מוצגות רק הקבוצות שלך" : "לא חובה. בלי בחירה מוצגות כל הקבוצות"}</span>
            </summary>
            <form action={saveGroups} className="flex flex-col gap-2 border-t border-line p-3">
              <fieldset className="flex max-h-60 flex-col gap-0.5 overflow-y-auto">
                <legend className="sr-only">המגמות וההקבצות שלי</legend>
                {groupRows.map((g) => (
                  <label key={g.id as string} className="flex items-start gap-3 rounded-md px-2 py-1.5 hover:bg-bg">
                    <input type="checkbox" name="g" value={g.id as string} defaultChecked={selected.has(g.id as string)} className="mt-1 size-4 accent-[var(--color-primary)]" />
                    <span><strong>{(g.subject as string) ?? g.name}</strong> <span className="text-sm text-muted">{g.teacher as string}</span></span>
                  </label>
                ))}
              </fieldset>
              <button className={btn + " self-start"}>שמירת הבחירה</button>
            </form>
          </details>
        )}
      </div>
    </Shell>
  );
}

function EventsList({ items }: { items: Row[] }) {
  if (!items.length) return <Empty>אין מבחנים או אירועים בשבועיים הקרובים.</Empty>;
  const dates = [...new Set(items.map((i) => i.date as string))];
  return (
    <section aria-labelledby="ev-h" className="overflow-hidden rounded-xl border border-line bg-card">
      <h2 id="ev-h" className="border-b border-line px-4 py-3 text-lg font-bold">מבחנים ואירועים בשבועיים הקרובים</h2>
      {dates.map((d) => (
        <section key={d} className="border-b border-line px-4 py-2.5 last:border-0">
          <h3 className="text-sm font-bold text-primary">{formatDate(d)}</h3>
          <ul className="mt-1 flex flex-col gap-1">
            {items.filter((i) => i.date === d).map((i, k) => (
              <li key={k} className="flex flex-wrap items-center gap-2">
                <Badge tone={i.tab === "exams" ? "warn" : "primary"}>{i.tab === "exams" ? "מבחן" : "אירוע"}</Badge>
                <span>{(i.text as string).replace(/^\d{1,2}\.\d{1,2}\.\d{4},\s*/, "").replace(/\s*\$/, "")}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}

async function Picker({ grade, hasClass }: { grade?: string; hasClass: boolean }) {
  const grades = (await sql`select id, name, division_id from grades order by grade_order`) as Row[];
  const classes = grade ? ((await sql`select id, name from classes where grade_id = ${grade} order by class_number`) as Row[]) : [];
  return (
    <Shell>
      <div className="mx-auto flex max-w-xl flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold">איזו כיתה?</h1>
          <p className="text-sm text-muted">בלי חשבון ובלי סיסמה. הבחירה נשמרת במכשיר שלך, ובפעם הבאה תגיעו ישר למערכת.</p>
        </div>
        <section aria-labelledby="g-h" className="rounded-xl border border-line bg-card p-4">
          <h2 id="g-h" className="mb-2 text-sm font-semibold text-muted">שכבה</h2>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {grades.map((g) => (
              <Link key={g.id as string} href={`/student?change=1&grade=${g.id}`} aria-current={grade === g.id ? "true" : undefined}
                className={`rounded-lg border py-2.5 text-center text-lg font-bold transition-colors ${grade === g.id ? "border-primary bg-primary text-white" : "border-line hover:border-primary hover:text-primary"}`}>
                {g.name as string}
              </Link>
            ))}
          </div>
          {grade && (
            <>
              <h2 className="mb-2 mt-4 text-sm font-semibold text-muted">כיתה</h2>
              <div className="enter grid grid-cols-3 gap-2 sm:grid-cols-4">
                {classes.map((c) => (
                  <form key={c.id as string} action={chooseClass}>
                    <input type="hidden" name="classId" value={c.id as string} />
                    <button className="w-full rounded-lg border border-line bg-card py-2.5 text-lg font-bold transition-colors hover:border-primary hover:bg-primary-soft hover:text-primary-strong">{c.name as string}</button>
                  </form>
                ))}
              </div>
            </>
          )}
        </section>
        {hasClass && <Link href="/student" className={btnGhostSm + " w-fit"}>חזרה למערכת שלי</Link>}
      </div>
    </Shell>
  );
}
