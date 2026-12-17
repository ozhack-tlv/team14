import { connection } from "next/server";
import { Suspense } from "react";
import { Card, Empty, Shell, Skeleton, btnGhost } from "@/components/ui";
import { requireTeacher } from "@/lib/auth";
import { sql } from "@/lib/db";
import { teacherNav } from "@/lib/nav";
import { markNotificationsRead } from "../actions";

export default function Page() {
  return (
    <Suspense fallback={<Shell nav={teacherNav}><Skeleton /></Shell>}>
      <Content />
    </Suspense>
  );
}

const fmt = new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

async function Content() {
  await connection();
  const user = await requireTeacher();
  const items = (await sql`select id, title, body, created_at, read_at from notifications
    where teacher_id = ${user.teacherId} order by created_at desc limit 50`) as Record<string, unknown>[];
  return (
    <Shell nav={teacherNav} who={user.name} switchTo={user.isAdmin ? { href: "/admin", label: "מעבר לניהול בית הספר" } : undefined}>
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">עדכונים</h1>
          {items.some((i) => !i.read_at) && <form action={markNotificationsRead}><button className={btnGhost}>סימון הכול כנקרא</button></form>}
        </div>
        {items.length === 0 ? <Empty>אין עדכונים.</Empty> : (
          <div className="flex flex-col gap-3">
            {items.map((n) => (
              <Card key={n.id as number} className={n.read_at ? "" : "border-primary/40 bg-primary-soft/40"}>
                <p className="font-semibold">{n.title as string}</p>
                {n.body ? <p className="mt-1 text-sm text-muted">{n.body as string}</p> : null}
                <p className="mt-2 text-xs text-muted">{fmt.format(new Date(n.created_at as string))}</p>
              </Card>
            ))}
          </div>
        )}
      </div>
    </Shell>
  );
}
