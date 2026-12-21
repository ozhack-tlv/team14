"use client";
// The real student page (src/app/student/page.tsx), 1:1, on the demo database.
// The class and groups the real site keeps in cookies (sf_class / sf_groups) live in db.me.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { DivisionBadge, Empty, Notice, btnGhostSm } from "@/components/ui";
import { addDays, currentOrNextSchoolDay, dayIndex, formatDate, formatShort, formatStamp, isSchoolDay, nextSchoolDay, todayIL, weekdayName } from "@/lib/dates";
import { DayView, WeekView } from "@/components/Timetable";
import { EVENT_KINDS, eventWhen, visibleTo, type EventKind } from "@/lib/eventKinds";
import { mutate, useDB, type DB } from "@/app/demo/_lib/store";
import { classDay, classEvents } from "@/app/demo/_lib/core";
import { DemoLoading, DemoShell } from "@/app/demo/_lib/ui";
import { BELLS, CLASSES, GRADES } from "@/app/demo/_lib/school";
import { classHasGroups } from "./groups/data";

const BASE = "/demo/student";
const nowIL = () => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
const time = new Map(BELLS.map((b) => [b.period, b]));

export default function StudentPage() {
  const db = useDB();
  const sp = useSearchParams();
  if (!db) return <DemoLoading />;
  const cls = CLASSES.find((c) => c.id === db.me.classId);
  if (!cls || sp.get("change")) return <Picker grade={sp.get("grade") ?? undefined} hasClass={!!cls} />;
  return <Content db={db} cls={cls} sp={sp} />;
}

function Content({ db, cls, sp }: { db: DB; cls: (typeof CLASSES)[number]; sp: URLSearchParams }) {
  const division = GRADES.find((g) => g.id === cls.gradeId)!.divisionId;
  const selected = new Set(db.me.groups ?? []);
  const todayReal = todayIL();
  const today = currentOrNextSchoolDay();
  const next = nextSchoolDay();
  const isWeek = sp.get("d") === "week";
  const isEvents = sp.get("d") === "events";
  const asked = sp.get("day") ?? sp.get("week") ?? "";
  const askedValid = /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked));
  // A requested date is shown as-is. A Saturday (or a malformed date) gets an explicit message, never another day silently.
  const badDate = asked && (!askedValid || !isSchoolDay(asked)) ? asked : "";
  const picked = askedValid && isSchoolDay(asked) ? asked : sp.get("d") === "next" ? next : today;
  const base = badDate && askedValid ? asked : picked;
  const weekStart = addDays(base, -dayIndex(base));
  const weekDates = Array.from({ length: 6 }, (_, i) => addDays(weekStart, i));
  const hasGroups = classHasGroups(cls.id);

  const dates = isEvents || badDate ? [] : isWeek ? weekDates : [picked];
  const twoWeeks = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const extra = classEvents(db, cls.id, cls.gradeId, isEvents ? twoWeeks : dates);
  const events = isEvents
    ? visibleTo(extra, selected).map((e) => ({
        date: e.date, sort: e.starts ?? String(e.period ?? 0).padStart(2, "0"), kind: e.kind,
        text: [e.title, eventWhen(e), e.room, e.details].filter(Boolean).join(", "),
      })).sort((a, b) => a.date.localeCompare(b.date) || a.sort.localeCompare(b.sort))
    : [];
  const days = dates.map((date) => ({ date, ...classDay(db, cls.id, date, dayIndex(date)), events: extra.filter((e) => e.date === date) }));
  const pub = !isWeek && !isEvents && !badDate
    ? db.versions.filter((v) => v.date === picked && v.status === "published").sort((a, b) => b.id - a.id)[0]
    : undefined;
  const futureUnpublished = !isWeek && !isEvents && !badDate && picked >= todayReal && !pub;

  const names = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳"];
  const dayMode = !isWeek && !isEvents;
  const tab = (on: boolean) => `flex min-h-10 flex-1 items-center whitespace-nowrap justify-center rounded-md px-2 text-sm font-semibold transition-colors ${on ? "bg-card text-primary shadow-[0_0_0_1px_var(--color-line)]" : "text-muted hover:text-fg"}`;
  const showToday = isSchoolDay(todayReal) && dayIndex(todayReal) <= 4;
  return (
    <DemoShell>
      <div className="mx-auto flex max-w-2xl flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1 className="text-3xl font-bold">{cls.name}</h1>
            <DivisionBadge id={division} />
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
            {hasGroups && (
              <Link href={`${BASE}/groups`} className={btnGhostSm + (selected.size ? "" : " !border-primary text-primary")}>
                {selected.size ? `המגמות שלי (${selected.size})` : "בחירת מגמות"}
              </Link>
            )}
            <Link href={`${BASE}?change=1`} className={btnGhostSm}>החלפת כיתה</Link>
          </div>
        </div>

        <nav aria-label="מה להציג" className="flex gap-0.5 rounded-lg border border-line bg-bg p-0.5">
          {showToday && <Link href={`${BASE}?day=${todayReal}`} aria-current={dayMode && picked === todayReal ? "page" : undefined} className={tab(dayMode && picked === todayReal)}>היום</Link>}
          <Link href={`${BASE}?day=${next}`} aria-current={dayMode && picked === next ? "page" : undefined} className={tab(dayMode && picked === next)}>{next === addDays(todayReal, 1) ? "מחר" : weekdayName(next)}</Link>
          <Link href={`${BASE}?d=week&week=${weekStart}`} aria-current={isWeek ? "page" : undefined} className={tab(isWeek)}>שבוע</Link>
          <Link href={`${BASE}?d=events`} aria-current={isEvents ? "page" : undefined} className={tab(isEvents)}>מבחנים</Link>
        </nav>

        {!isEvents && (
          <div className="flex items-stretch gap-1">
            <Link href={`${BASE}?${isWeek ? "d=week&week" : "day"}=${addDays(weekStart, -7)}`} className="grid w-9 shrink-0 place-items-center rounded-md text-lg text-muted hover:bg-card hover:text-primary" aria-label="השבוע הקודם">›</Link>
            <nav aria-label="ימי השבוע" className="grid flex-1 grid-cols-6 gap-1">
              {weekDates.map((d, i) => {
                const on = dayMode && d === picked;
                return (
                  <Link key={d} href={`${BASE}?day=${d}`} aria-current={on ? "page" : undefined} aria-label={`${weekdayName(d)} ${formatShort(d)}`}
                    className={`flex min-h-11 flex-col items-center justify-center rounded-md text-sm leading-tight transition-colors ${on ? "bg-primary text-white" : "bg-card text-fg hover:bg-primary-soft"} ${d === todayReal && !on ? "ring-1 ring-primary" : ""}`}>
                    <span className="font-bold">{names[i]}</span>
                    <span className={`tnum text-xs ${on ? "text-white/85" : "text-muted"}`}>{d === todayReal ? "היום" : `${d.slice(8, 10)}.${d.slice(5, 7)}`}</span>
                  </Link>
                );
              })}
            </nav>
            <Link href={`${BASE}?${isWeek ? "d=week&week" : "day"}=${addDays(weekStart, 7)}`} className="grid w-9 shrink-0 place-items-center rounded-md text-lg text-muted hover:bg-card hover:text-primary" aria-label="השבוע הבא">‹</Link>
          </div>
        )}

        {(() => {
          const recent = db.pushes.filter((p) => p.role === "student" && p.classId === cls.id).slice(-3).reverse();
          if (!recent.length || isWeek || isEvents) return null;
          return (
            <section role="status" aria-label="התראות לכיתה" className="enter flex flex-col gap-2">
              {recent.map((p) => (
                <div key={p.id} className="flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary-soft/70 px-4 py-3">
                  <span aria-hidden className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-primary text-white">
                    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold text-primary-strong">{p.title}</p>
                    <p className="whitespace-pre-line text-sm">{p.body}</p>
                  </div>
                </div>
              ))}
            </section>
          );
        })()}
        {badDate && (
          <Notice tone="warn">{askedValid ? `ב${weekdayName(badDate)} ${formatShort(badDate)} אין לימודים.` : "התאריך בקישור לא תקין."} בחרו יום מהשבוע.</Notice>
        )}
        {futureUnpublished && (
          <Notice tone="warn">העדכונים ליום הזה עוד לא פורסמו, לכן מוצגת המערכת הקבועה.{picked === next && nowIL() < "21:30" ? " הפרסום מתוכנן להיום ב־21:30." : ""}</Notice>
        )}

        {isEvents ? <EventsList items={events} />
          : isWeek ? <WeekView days={days} names={names} selected={selected} time={time} weekDates={weekDates} base={BASE} />
          : days.map((d) => <DayView key={d.date} {...d} time={time} selected={selected} published={pub?.publishedAt ? formatStamp(pub.publishedAt) : null} />)}

      </div>
    </DemoShell>
  );
}

type ListItem = { date: string; kind: EventKind; text: string };
function EventsList({ items }: { items: ListItem[] }) {
  if (!items.length) return <Empty>אין מבחנים, הגשות או אירועים בשבועיים הקרובים.</Empty>;
  const dates = [...new Set(items.map((i) => i.date))];
  return (
    <section aria-labelledby="ev-h" className="overflow-hidden rounded-xl border border-line bg-card">
      <h2 id="ev-h" className="border-b border-line px-4 py-3 text-lg font-bold">מבחנים, הגשות ואירועים בשבועיים הקרובים</h2>
      {dates.map((d) => (
        <section key={d} className="border-b border-line px-4 py-2.5 last:border-0">
          <h3 className="text-sm font-bold text-primary">{formatDate(d)}</h3>
          <ul className="mt-1 flex flex-col gap-1.5">
            {items.filter((i) => i.date === d).map((i, k) => (
              <li key={k} className="flex items-start gap-2">
                <span className={`mt-0.5 inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${EVENT_KINDS[i.kind].cls}`}><span aria-hidden>{EVENT_KINDS[i.kind].icon}</span>{EVENT_KINDS[i.kind].text}</span>
                <span>{i.text.replace(/^\d{1,2}\.\d{1,2}\.\d{4},\s*/, "").replace(/\s*\*$/, "")}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}

function Picker({ grade, hasClass }: { grade?: string; hasClass: boolean }) {
  const router = useRouter();
  const classes = grade ? CLASSES.filter((c) => c.gradeId === grade) : [];
  // Real: chooseClass() sets sf_class, clears sf_groups, then step 2 if the class has majors / groups.
  const choose = (classId: string) => {
    mutate((db) => { db.me.classId = classId; db.me.groups = null; });
    router.push(classHasGroups(classId) ? `${BASE}/groups?step=2` : BASE);
  };
  return (
    <DemoShell>
      <div className="mx-auto flex max-w-xl flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold">איזו כיתה?</h1>
          <p className="text-sm text-muted">בלי חשבון ובלי סיסמה. הבחירה נשמרת במכשיר שלך, ובפעם הבאה תגיעו ישר למערכת.</p>
        </div>
        <section aria-labelledby="g-h" className="rounded-xl border border-line bg-card p-4">
          <h2 id="g-h" className="mb-2 text-sm font-semibold text-muted">שכבה</h2>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {GRADES.map((g) => (
              <Link key={g.id} href={`${BASE}?change=1&grade=${g.id}`} aria-current={grade === g.id ? "true" : undefined}
                className={`rounded-lg border py-2.5 text-center text-lg font-bold transition-colors ${grade === g.id ? "border-primary bg-primary text-white" : "border-line hover:border-primary hover:text-primary"}`}>
                {g.name}
              </Link>
            ))}
          </div>
          {grade && (
            <>
              <h2 className="mb-2 mt-4 text-sm font-semibold text-muted">כיתה</h2>
              <div className="enter grid grid-cols-3 gap-2 sm:grid-cols-4">
                {classes.map((c) => (
                  <button key={c.id} type="button" onClick={() => choose(c.id)} className="w-full rounded-lg border border-line bg-card py-2.5 text-lg font-bold transition-colors hover:border-primary hover:bg-primary-soft hover:text-primary-strong">{c.name}</button>
                ))}
              </div>
            </>
          )}
        </section>
        {hasClass && <Link href={BASE} className={btnGhostSm + " w-fit"}>חזרה למערכת שלי</Link>}
      </div>
    </DemoShell>
  );
}
