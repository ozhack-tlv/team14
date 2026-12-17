import Link from "next/link";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { Badge, Card, DivisionBadge, Empty, Shell, Skeleton, btn, btnGhost } from "@/components/ui";
import { sql } from "@/lib/db";
import { addDays, currentOrNextSchoolDay, dayIndex, formatDate, nextSchoolDay } from "@/lib/dates";
import { classDay, type DayLesson } from "@/lib/schedule/run";
import { chooseClass } from "./actions";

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
  const view = sp.d === "tomorrow" ? "tomorrow" : sp.d === "week" ? "week" : "today";
  const today = currentOrNextSchoolDay();
  const tomorrow = nextSchoolDay();
  const slots = (await sql`select period, starts, ends from bell_times`) as Row[];
  const time = new Map(slots.map((s) => [s.period as number, s]));

  const dates = view === "week"
    ? Array.from({ length: 6 }, (_, i) => addDays(addDays(today, -dayIndex(today)), i))
    : [view === "tomorrow" ? tomorrow : today];
  const days = await Promise.all(dates.map(async (date) => ({ date, ...(await classDay(cls.id as string, date, dayIndex(date))) })));
  const notYetPublished = view === "tomorrow" && !days[0].published && nowIL() < "21:30";

  const tab = (on: boolean) => `rounded-xl px-4 py-2 text-sm font-medium ${on ? "bg-primary text-white" : "border border-line bg-card"}`;
  return (
    <Shell who={`כיתה ${cls.name}`}>
      <div className="mx-auto flex max-w-xl flex-col gap-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold">{cls.name as string}</h1>
            <DivisionBadge id={cls.division_id as "middle" | "high"} />
          </div>
          <div className="flex gap-2 text-sm">
            <Link href="/student/groups" className={btnGhost + " px-3 py-1.5"}>מגמות והקבצות</Link>
            <Link href="/student?change=1" className={btnGhost + " px-3 py-1.5"}>החלפת כיתה</Link>
          </div>
        </div>
        <div className="flex gap-2">
          <Link href="/student" className={tab(view === "today")}>היום</Link>
          <Link href="/student?d=tomorrow" className={tab(view === "tomorrow")}>מחר</Link>
          <Link href="/student?d=week" className={tab(view === "week")}>השבוע</Link>
        </div>
        {notYetPublished && (
          <p className="rounded-xl bg-warn-soft p-3 text-sm font-medium text-warn">
            זו המערכת הקבועה למחר. המערכת המעודכנת תתפרסם היום ב-21:30, ואז היא תופיע כאן אוטומטית.
          </p>
        )}
        {days.map((d) => <DayCard key={d.date} {...d} time={time} selected={selected} showDate={view === "week"} />)}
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
    <Card className="flex flex-col gap-4">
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
              <li key={p} className="flex gap-4 py-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft font-bold text-primary">{p}</span>
                <div className="min-w-0 flex-1">
                  <p dir="ltr" className="text-start text-xs text-muted">{time.get(p)?.starts as string}–{time.get(p)?.ends as string}</p>
                  <div className="mt-0.5 flex flex-col gap-1.5">
                    {here.map((l, i) => (
                      <p key={i} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-semibold">{l.subject}</span>
                        {l.teacher && <span className="text-sm text-muted">{l.teacher}</span>}
                        {l.room && <span className="text-xs text-muted">· {l.room}</span>}
                        {l.status === "moved" && <Badge tone="primary">{p < l.originalPeriod ? "הוקדם" : "נדחה"} משעה {l.originalPeriod}</Badge>}
                        {l.status === "substitute" && <Badge tone="warn">מילוי מקום</Badge>}
                        {l.note && <span className="text-xs text-muted">({l.note})</span>}
                      </p>
                    ))}
                    {ext.map((e, i) => <p key={`e${i}`} className="text-sm text-muted">{e.subject} · מחוץ למערכת (חמד״ע)</p>)}
                  </div>
                  {here.length > 1 && <p className="mt-1 text-xs text-muted">שיעורים מקבילים. אפשר לבחור את הקבוצה שלכם ב&quot;מגמות והקבצות&quot;.</p>}
                </div>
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
