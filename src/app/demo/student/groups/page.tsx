"use client";
// The real groups page (src/app/student/groups/page.tsx), 1:1, on the demo database.
// Step 2 after choosing a class (and reachable later from "המגמות שלי"):
// the student taps their majors and group teachers, so the timetable shows only their lessons.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Empty, btn, btnGhost } from "@/components/ui";
import { mutate, useDB } from "@/app/demo/_lib/store";
import { className, subjectName, teacherName } from "@/app/demo/_lib/core";
import { DemoLoading, DemoShell } from "@/app/demo/_lib/ui";
import { classGroups } from "./data";

type G = { id: string; name: string; kind: string; subject: string | null; teacher: string | null };

export default function GroupsPage() {
  const db = useDB();
  const sp = useSearchParams();
  const router = useRouter();
  const classId = db?.me.classId ?? null;
  useEffect(() => { if (db && !classId) router.replace("/demo/student?change=1"); }, [db, classId, router]);
  if (!db || !classId) return <DemoLoading />;

  const firstTime = sp.get("step") === "2";
  const selected = new Set(db.me.groups ?? []);
  const groups: G[] = classGroups(classId).map((g) => ({ id: g.id, name: g.name, kind: g.kind, subject: subjectName(g.subjectId), teacher: teacherName(db, g.teacherId) }));
  const he = (a: string, b: string) => a.localeCompare(b, "he");
  const majors = groups.filter((g) => g.kind === "major").sort((a, b) => he(`${a.subject}${a.teacher}`, `${b.subject}${b.teacher}`));
  const bySubject = new Map<string, G[]>();
  for (const g of groups.filter((g) => g.kind !== "major")) {
    const k = g.subject ?? g.name;
    (bySubject.get(k) ?? bySubject.set(k, []).get(k)!).push(g);
  }
  const subjects = [...bySubject.keys()].sort(he);

  // Real: saveGroups() keeps only groups of the student's class, then back to the timetable.
  const save = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const picked = new FormData(e.currentTarget).getAll("g").map(String);
    const valid = picked.filter((id) => groups.some((g) => g.id === id));
    mutate((d) => { d.me.groups = valid.length ? valid : null; });
    router.push("/demo/student");
  };

  return (
    <DemoShell>
      <form onSubmit={save} className="mx-auto flex max-w-2xl flex-col gap-4">
        <div>
          {firstTime && <p className="mb-1 text-sm font-semibold text-primary">שלב 2 מתוך 2</p>}
          <h1 className="text-2xl font-bold">המגמות וההקבצות שלי, {className(classId)}</h1>
          <p className="mt-1 text-muted">מסמנים את המגמה ואת המורה שלך בכל מקצוע, והמערכת מציגה רק את השיעורים שלך. לא חובה: בלי סימון רואים את כל הקבוצות.</p>
        </div>
        {groups.length === 0 && <Empty>אין בכיתה הזו מגמות או הקבצות. אפשר להמשיך ישר למערכת.</Empty>}

        {majors.length > 0 && (
          <fieldset className="rounded-xl border border-line bg-card p-4">
            <legend className="px-1 text-lg font-bold">מגמות</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {majors.map((g) => <Tile key={g.id} g={g} title={g.subject ?? g.name} sub={g.teacher ?? undefined} on={selected.has(g.id)} />)}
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
                    {bySubject.get(s)!.map((g) => <Tile key={g.id} g={g} title={g.teacher ?? g.name} on={selected.has(g.id)} compact />)}
                  </div>
                </div>
              ))}
            </div>
          </fieldset>
        )}

        <div className="sticky bottom-0 -mx-4 flex flex-wrap gap-2 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
          <button className={btn + " flex-1 sm:flex-none sm:px-8"}>{firstTime ? "שמירה והמשך למערכת" : "שמירה"}</button>
          <Link href="/demo/student" className={btnGhost}>{firstTime ? "דילוג" : "ביטול"}</Link>
        </div>
      </form>
    </DemoShell>
  );
}

function Tile({ g, title, sub, on, compact }: { g: G; title: string; sub?: string; on: boolean; compact?: boolean }) {
  return (
    <label className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-line-strong/40 bg-card transition-colors hover:border-primary has-checked:border-primary has-checked:bg-primary-soft has-checked:text-primary-strong has-focus-visible:ring-2 has-focus-visible:ring-primary ${compact ? "px-3 py-1.5" : "px-3 py-2.5"}`}>
      <input type="checkbox" name="g" value={g.id} defaultChecked={on} className="size-5 shrink-0 focus-visible:outline-none" />
      <span className="min-w-0 leading-tight">
        <span className="block font-semibold">{title}</span>
        {sub && <span className="block text-sm text-muted">{sub}</span>}
      </span>
    </label>
  );
}
