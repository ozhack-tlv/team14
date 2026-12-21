"use client";
import { Card, Empty, btnGhost } from "@/components/ui";
import { DemoLoading, DemoShell, teacherNav, useDemoTeacher } from "@/app/demo/_lib/ui";
import { markNotificationsRead } from "../_actions";

const fmt = new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

export default function DemoTeacherNotifications() {
  const s = useDemoTeacher();
  if (!s) return <DemoLoading nav={teacherNav} />;
  const { db, user } = s;
  const items = db.notifications.filter((n) => n.teacherId === user.teacherId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50);

  return (
    <DemoShell nav={teacherNav} who={user.name}>
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">עדכונים</h1>
          {items.some((i) => !i.readAt) && <button type="button" onClick={() => markNotificationsRead()} className={btnGhost}>סימון הכול כנקרא</button>}
        </div>
        {items.length === 0 ? <Empty>אין עדכונים.</Empty> : (
          <div className="flex flex-col gap-3">
            {items.map((n) => (
              <Card key={n.id} className={n.readAt ? "" : "border-primary/40 bg-primary-soft/40"}>
                <p className="font-semibold">{n.title}</p>
                {n.body ? <p className="mt-1 text-sm text-muted">{n.body}</p> : null}
                <p className="mt-2 text-xs text-muted">{fmt.format(new Date(n.createdAt))}</p>
              </Card>
            ))}
          </div>
        )}
      </div>
    </DemoShell>
  );
}
