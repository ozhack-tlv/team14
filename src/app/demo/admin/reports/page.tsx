"use client";
import { Card, Empty } from "@/components/ui";
import { teacherName } from "@/app/demo/_lib/core";
import { DemoLoading, DemoShell, adminNav } from "@/app/demo/_lib/ui";
import { useAdmin } from "../_parts";

export default function DemoReportsPage() {
  const s = useAdmin();
  if (!s) return <DemoLoading nav={adminNav} wide />;
  const { db, user } = s;

  const subCounts = new Map<string, number>();
  const cancelCounts = new Map<string, number>();
  const pubIds = new Set(db.versions.filter((v) => v.status === "published").map((v) => v.id));
  for (const d of db.daily) {
    if (!pubIds.has(d.versionId)) continue;
    if (d.status === "substitute" && d.teacherId) subCounts.set(d.teacherId, (subCounts.get(d.teacherId) ?? 0) + 1);
    if (d.status === "cancelled") cancelCounts.set(d.lessonId, (cancelCounts.get(d.lessonId) ?? 0) + 1);
  }
  const absCounts = new Map<string, number>();
  for (const a of db.absences) {
    if (a.status === "active") absCounts.set(a.teacherId, (absCounts.get(a.teacherId) ?? 0) + 1);
  }

  const topSubs = [...subCounts.entries()].sort((a, b) => b[1] - a[1]);
  const topAbs = [...absCounts.entries()].sort((a, b) => b[1] - a[1]);
  const totalSubs = [...subCounts.values()].reduce((a, b) => a + b, 0);
  const totalCancels = [...cancelCounts.values()].reduce((a, b) => a + b, 0);

  return (
    <DemoShell nav={adminNav} who={user.name} wide>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold">דוחות וסטטיסטיקות</h1>
          <p className="text-muted">סיכום היעדרויות, מילויי מקום ושיעורים שבוטלו בבית הספר לדוגמה.</p>
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["היעדרויות פעילות", db.absences.filter((a) => a.status === "active").length],
            ["מילויי מקום שפורסמו", totalSubs],
            ["שיעורים שבוטלו", totalCancels],
            ["גרסאות מפורסמות", pubIds.size],
          ].map(([label, n]) => (
            <Card key={String(label)} className="flex flex-col gap-1">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="tnum text-3xl font-bold text-primary">{n}</dd>
            </Card>
          ))}
        </dl>
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">מילויי מקום לפי מורה</h2>
            {topSubs.length === 0 ? <Empty>עדיין אין מילויי מקום מפורסמים.</Empty> : (
              <ul className="divide-y divide-line text-sm">
                {topSubs.map(([tid, n]) => (
                  <li key={tid} className="flex items-center justify-between py-2">
                    <span className="font-medium">{teacherName(db, tid)}</span>
                    <span className="tnum font-bold text-primary">{n} שעות</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">היעדרויות לפי מורה</h2>
            {topAbs.length === 0 ? <Empty>אין היעדרויות רשומות.</Empty> : (
              <ul className="divide-y divide-line text-sm">
                {topAbs.map(([tid, n]) => (
                  <li key={tid} className="flex items-center justify-between py-2">
                    <span className="font-medium">{teacherName(db, tid)}</span>
                    <span className="tnum font-bold">{n} ימים</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </DemoShell>
  );
}
