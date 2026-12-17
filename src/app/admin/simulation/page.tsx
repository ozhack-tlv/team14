import { connection } from "next/server";
import { Suspense } from "react";
import { Card, Shell, Skeleton, btn, input } from "@/components/ui";
import { sql } from "@/lib/db";
import { formatDate, isSchoolDay, nextSchoolDay } from "@/lib/dates";
import { solve } from "@/lib/engine/engine";
import { adminNav } from "@/lib/nav";
import { loadEngineInput } from "@/lib/schedule/load";
import { rowsFromResult } from "@/lib/schedule/run";
import { requireAdmin } from "@/lib/auth";
import { ResultView } from "../ResultView";

export default function Simulation({ searchParams }: PageProps<"/admin/simulation">) {
  return (
    <Suspense fallback={<Shell nav={adminNav}><Skeleton /></Shell>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/admin/simulation">["searchParams"] }) {
  await connection();
  await requireAdmin();
  const sp = await searchParams;
  const dateParam = typeof sp.date === "string" ? sp.date : "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && isSchoolDay(dateParam) ? dateParam : nextSchoolDay();
  const picked = (Array.isArray(sp.t) ? sp.t : sp.t ? [sp.t] : []).filter((t) => /^tch_[a-f0-9]{10}$/.test(t)).slice(0, 15);
  const teachers = await sql`select id, full_name from teachers where active order by full_name`;

  let view = null;
  if (picked.length) {
    const input = await loadEngineInput(date, picked.map((teacherId) => ({ teacherId, from: 0, to: 10 })));
    const result = solve(input);
    view = { rows: rowsFromResult(result, input), result, input };
  }
  return (
    <Shell nav={adminNav} who="מנהל">
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-3xl font-bold">סימולציה</h1>
          <p className="text-muted">בחרו מורים נעדרים ותאריך, וראו איך האלגוריתם מגיב. לא נשמר דבר, ושום נתון אמיתי לא משתנה.</p>
        </div>
        <Card>
          <form className="flex flex-col gap-3">
            <label className="text-sm text-muted">תאריך
              <input type="date" name="date" defaultValue={date} className={input + " max-w-xs"} />
            </label>
            <label className="text-sm text-muted">מורים נעדרים (עד 15, Ctrl או Cmd לבחירה מרובה)
              <select name="t" multiple size={10} defaultValue={picked} className={input}>
                {teachers.map((t) => <option key={t.id as string} value={t.id as string}>{t.full_name as string}</option>)}
              </select>
            </label>
            <button className={btn + " w-fit"}>הפעלת סימולציה</button>
          </form>
        </Card>
        {view && (
          <>
            <Card>
              <p className="font-semibold">סימולציה ל{formatDate(date)} · {picked.length} מורים נעדרים</p>
              <p className="mt-1 text-sm text-muted">
                שיעורים מושפעים: {view.result.stats.absencesLessons} · הועברו: {view.result.stats.moved} · מילוי מקום: {view.result.stats.substituted} · בוטלו: {view.result.stats.cancelled} ·
                חלונות שנמנעו: {view.result.stats.windowsAvoided} · {view.result.stats.computeMs} מ״ס · בדיקת תקינות: {view.result.violations.length === 0 ? "עברה" : `${view.result.violations.length} הפרות`}
              </p>
            </Card>
            <ResultView rows={view.rows} classDivision={view.input.classDivision} />
          </>
        )}
      </div>
    </Shell>
  );
}
