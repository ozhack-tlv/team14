import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Empty, Shell, Skeleton } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatShort, isSchoolDay, nextSchoolDay, weekdayName } from "@/lib/dates";
import { adminNav } from "@/lib/nav";
import { versionRows } from "@/lib/schedule/run";
import { ResultView } from "../ResultView";

export default function ChangesPage({ searchParams }: PageProps<"/admin/changes">) {
  return (
    <Suspense fallback={<Shell nav={adminNav} wide><Skeleton /></Shell>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/admin/changes">["searchParams"] }) {
  await connection();
  const user = await requireAdmin();
  const sp = await searchParams;
  const d = typeof sp.date === "string" ? sp.date : "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(d) && isSchoolDay(d) ? d : nextSchoolDay();
  const [version] = (await sql`select id, status, summary from schedule_versions where date = ${date} and status in ('draft','published')
    order by id desc limit 1`) as Record<string, unknown>[];
  const rows = version ? await versionRows(version.id as number) : [];
  const classes = (await sql`select c.id, g.division_id from classes c join grades g on g.id = c.grade_id`) as Record<string, unknown>[];
  const classDivision = Object.fromEntries(classes.map((c) => [c.id as string, c.division_id as "middle" | "high"]));
  const s = (version?.summary ?? {}) as Record<string, unknown>;
  return (
    <Shell nav={adminNav} who={user.name} switchTo={{ href: "/teacher", label: "המערכת האישית שלי" }} wide>
      <div className="flex flex-col gap-4">
        <div>
          <Link href={`/admin?date=${date}`} className="text-sm text-primary underline">חזרה ללוח הבקרה</Link>
          <h1 className="text-2xl font-bold sm:text-3xl">פירוט השינויים · {weekdayName(date)} {formatShort(date)}</h1>
          <p className="text-muted">{version ? (version.status === "published" ? "המערכת שפורסמה." : "טיוטה, עוד לא פורסמה לתלמידים.") : "אין עדיין שינויים ליום הזה."} לכל כיתה שהשתנתה: לפני ואחרי.</p>
        </div>
        {!version ? <Empty>אין שינויים ליום הזה.</Empty> : <ResultView rows={rows} classDivision={classDivision} />}
        {version && (
          <details className="text-sm text-muted">
            <summary className="cursor-pointer">פרטים טכניים</summary>
            <p className="mt-1">זמן חישוב {String(s.computeMs ?? "-")} מ״ש · בדיקת תקינות: {Number(s.violations ?? 0) === 0 ? "עברה" : `${String(s.violations)} הפרות`} · חלונות שנמנעו: {String(s.windowsAvoided ?? 0)}</p>
          </details>
        )}
      </div>
    </Shell>
  );
}
