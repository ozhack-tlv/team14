import Link from "next/link";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Card, Empty, Shell, Skeleton, btn, btnGhost } from "@/components/ui";
import { sql } from "@/lib/db";
import { saveGroups } from "../actions";

export default function GroupsPage() {
  return (
    <Suspense fallback={<Shell><Skeleton /></Shell>}>
      <Content />
    </Suspense>
  );
}

type Row = Record<string, unknown>;
const KIND: Record<string, string> = { major: "מגמות", ability_group: "הקבצות", split_group: "קבוצות", cross_class_group: "קבוצות משותפות" };

async function Content() {
  await connection();
  const store = await cookies();
  const classId = store.get("sf_class")?.value;
  if (!classId) redirect("/student?change=1");
  const selected = new Set((store.get("sf_groups")?.value ?? "").split(",").filter(Boolean));
  const groups = (await sql`
    select g.id, g.name, g.kind, s.name as subject, t.full_name as teacher
    from study_groups g join study_group_classes sc on sc.group_id = g.id and sc.class_id = ${classId}
    left join subjects s on s.id = g.subject_id left join teachers t on t.id = g.teacher_id
    where g.kind <> 'whole_class' order by g.kind, s.name, t.full_name`) as Row[];
  const byKind = new Map<string, Row[]>();
  for (const g of groups) (byKind.get(g.kind as string) ?? byKind.set(g.kind as string, []).get(g.kind as string)!).push(g);
  return (
    <Shell>
      <form action={saveGroups} className="mx-auto flex max-w-xl flex-col gap-5">
        <div>
          <h1 className="text-2xl font-bold">המגמות וההקבצות שלי</h1>
          <p className="text-muted">סמנו את המגמות וההקבצות שלכם והמערכת תותאם אישית, ותציג רק את השיעורים שלכם. זה לא חובה: אם לא תסמנו כלום, תראו את כל הקבוצות של הכיתה.</p>
        </div>
        {groups.length === 0 && <Empty>אין קבוצות מיוחדות בכיתה הזו.</Empty>}
        {[...byKind.entries()].map(([kind, list]) => (
          <Card key={kind} className="flex flex-col gap-2">
            <h2 className="font-bold">{KIND[kind] ?? kind}</h2>
            {list.map((g) => (
              <label key={g.id as string} className="flex items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-bg">
                <input type="checkbox" name="g" value={g.id as string} defaultChecked={selected.has(g.id as string)} className="mt-1" />
                <span><strong>{(g.subject as string) ?? g.name}</strong> <span className="text-sm text-muted">{g.teacher as string}</span></span>
              </label>
            ))}
          </Card>
        ))}
        <div className="flex gap-3">
          <button className={btn + " flex-1"}>שמירה</button>
          <Link href="/student" className={btnGhost}>חזרה</Link>
        </div>
      </form>
    </Shell>
  );
}
