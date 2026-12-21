"use client";
import Link from "next/link";
import { Empty, Notice, btnGhost } from "@/components/ui";
import { formatDate, nextSchoolDay } from "@/lib/dates";
import { ResultView } from "@/app/admin/ResultView";
import { classDivision, versionRows } from "@/app/demo/_lib/core";
import { CLASSES } from "@/app/demo/_lib/school";
import { DemoLoading, DemoShell, adminNav } from "@/app/demo/_lib/ui";
import { useAdmin, useSP } from "../_parts";

const CLASS_DIV = Object.fromEntries(CLASSES.map((c) => [c.id, classDivision(c.id)])) as Record<string, "middle" | "high">;

export default function DemoChangesPage() {
  const s = useAdmin();
  const sp = useSP();
  if (!s) return <DemoLoading nav={adminNav} wide />;
  const { db, user } = s;
  const dateParam = sp.str("date");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : nextSchoolDay();
  const version = [...db.versions].filter((v) => v.date === date && (v.status === "draft" || v.status === "published")).sort((a, b) => b.id - a.id)[0];
  const rows = version ? versionRows(db, version.id) : [];
  const unresolved = version ? db.unresolved.filter((u) => u.versionId === version.id) : [];

  return (
    <DemoShell nav={adminNav} who={user.name} wide>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">פירוט השינויים</h1>
            <p className="text-muted">{formatDate(date)}{version ? (version.status === "published" ? " · מפורסם" : " · טיוטה") : ""}</p>
          </div>
          <Link href={`/demo/admin?date=${date}`} className={btnGhost}>חזרה ללוח הבקרה</Link>
        </div>
        {unresolved.length > 0 && (
          <Notice tone="danger">
            <p className="font-bold">שיעורים שלא נמצא להם פתרון:</p>
            <ul className="mt-1 list-disc ps-5 text-sm">{unresolved.map((u, i) => <li key={i}>{u.description}</li>)}</ul>
          </Notice>
        )}
        {!version ? <Empty>אין טיוטה או מערכת מפורסמת ליום הזה.</Empty> : <ResultView rows={rows} classDivision={CLASS_DIV} />}
      </div>
    </DemoShell>
  );
}
