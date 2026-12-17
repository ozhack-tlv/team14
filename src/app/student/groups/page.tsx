import Link from "next/link";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Empty, Shell, Skeleton, btn, btnGhost } from "@/components/ui";
import { sql } from "@/lib/db";
import { saveGroups } from "../actions";

// Step 2 after choosing a class (and reachable later from "המגמות שלי"):
// the student taps their majors and group teachers, so the timetable shows only their lessons.
export default function GroupsPage({ searchParams }: PageProps<"/student/groups">) {
  return (
    <Suspense fallback={<Shell><Skeleton /></Shell>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

type Row = Record<string, unknown>;

async function Content({ searchParams }: { searchParams: PageProps<"/student/groups">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const store = await cookies();
  const classId = store.get("sf_class")?.value;
  if (!classId) redirect("/student?change=1");
  const firstTime = sp.step === "2";
  const selected = new Set((store.get("sf_groups")?.value ?? "").split(",").filter(Boolean));
  const [cls] = (await sql`select name from classes where id = ${classId}`) as Row[];
  const groups = (await sql`
    select g.id, g.name, g.kind, s.name as subject, t.full_name as teacher
    from study_groups g join study_group_classes sc on sc.group_id = g.id and sc.class_id = ${classId}
    left join subjects s on s.id = g.subject_id left join teachers t on t.id = g.teacher_id
    where g.kind <> 'whole_class'`) as Row[];
  const he = (a: string, b: string) => a.localeCompare(b, "he");
  const majors = groups.filter((g) => g.kind === "major").sort((a, b) => he(`${a.subject}${a.teacher}`, `${b.subject}${b.teacher}`));
  const bySubject = new Map<string, Row[]>();
  for (const g of groups.filter((g) => g.kind !== "major")) {
    const k = (g.subject as string) ?? (g.name as string);
    (bySubject.get(k) ?? bySubject.set(k, []).get(k)!).push(g);
  }
  const subjects = [...bySubject.keys()].sort(he);

  return (
    <Shell>
      <form action={saveGroups} className="mx-auto flex max-w-2xl flex-col gap-4">
        <div>
          {firstTime && <p className="mb-1 text-sm font-semibold text-primary">שלב 2 מתוך 2</p>}
          <h1 className="text-2xl font-bold">המגמות וההקבצות שלי{cls ? `, ${cls.name as string}` : ""}</h1>
          <p className="mt-1 text-muted">מסמנים את המגמה ואת המורה שלך בכל מקצוע, והמערכת מציגה רק את השיעורים שלך. לא חובה: בלי סימון רואים את כל הקבוצות.</p>
        </div>
        {groups.length === 0 && <Empty>אין בכיתה הזו מגמות או הקבצות. אפשר להמשיך ישר למערכת.</Empty>}

        {majors.length > 0 && (
          <fieldset className="rounded-xl border border-line bg-card p-4">
            <legend className="px-1 text-lg font-bold">מגמות</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {majors.map((g) => <Tile key={g.id as string} g={g} title={g.subject as string} sub={g.teacher as string} on={selected.has(g.id as string)} />)}
            </div>
          </fieldset>
        )}

        {subjects.length > 0 && (
          <fieldset className="rounded-xl border border-line bg-card p-4">
            <legend className="px-1 text-lg font-bold">הקבצות וקבוצות</legend>
            <p className="mb-3 text-sm text-muted">בכל מקצוע לוחצים על המורה שלך.</p>
            <div className="flex flex-col divide-y divide-line">
              {subjects.map((s) => (
                <div key={s} role="group" aria-label={s} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center">
                  <span className="font-semibold sm:w-40 sm:shrink-0">{s}</span>
                  <div className="flex flex-wrap gap-2">
                    {bySubject.get(s)!.map((g) => <Tile key={g.id as string} g={g} title={(g.teacher as string) ?? (g.name as string)} on={selected.has(g.id as string)} compact />)}
                  </div>
                </div>
              ))}
            </div>
          </fieldset>
        )}

        <div className="sticky bottom-0 -mx-4 flex flex-wrap gap-2 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
          <button className={btn + " flex-1 sm:flex-none sm:px-8"}>{firstTime ? "שמירה והמשך למערכת" : "שמירה"}</button>
          <Link href="/student" className={btnGhost}>{firstTime ? "דילוג" : "ביטול"}</Link>
        </div>
      </form>
    </Shell>
  );
}

function Tile({ g, title, sub, on, compact }: { g: Row; title: string; sub?: string; on: boolean; compact?: boolean }) {
  return (
    <label className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-line-strong/40 bg-card transition-colors hover:border-primary has-checked:border-primary has-checked:bg-primary-soft has-checked:text-primary-strong has-focus-visible:ring-2 has-focus-visible:ring-primary ${compact ? "px-3 py-1.5" : "px-3 py-2.5"}`}>
      <input type="checkbox" name="g" value={g.id as string} defaultChecked={on} className="size-5 shrink-0 focus-visible:outline-none" />
      <span className="min-w-0 leading-tight">
        <span className="block font-semibold">{title}</span>
        {sub && <span className="block text-sm text-muted">{sub}</span>}
      </span>
    </label>
  );
}
