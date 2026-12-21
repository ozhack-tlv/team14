"use client";
import { detailsSummary } from "@/lib/eventMaterials";
import { useRouter, useSearchParams } from "next/navigation";
import { Badge, Card, Empty, Notice, btnGhostSm } from "@/components/ui";
import { formatShort, nextSchoolDay, todayIL, weekdayName } from "@/lib/dates";
import { EVENT_KINDS, eventWhen } from "@/lib/eventKinds";
import { BELLS } from "@/app/demo/_lib/school";
import { DemoLoading, DemoShell, teacherNav, useDemoTeacher } from "@/app/demo/_lib/ui";
import { cancelTask } from "../_actions";
import { myGroupLessons, myGroups, myRequests } from "../_data";
import { TaskForm } from "./TaskForm";

const STATUS: Record<string, { label: string; tone: "warn" | "success" | "danger" }> = {
  pending: { label: "מחכה לאישור", tone: "warn" },
  approved: { label: "אושר ומופיע לתלמידים", tone: "success" },
  rejected: { label: "נדחה", tone: "danger" },
};

export default function DemoTeacherTasks() {
  const s = useDemoTeacher();
  const sp = useSearchParams();
  const router = useRouter();
  if (!s) return <DemoLoading nav={teacherNav} />;
  const { db, user } = s;
  const groups = myGroups(db, user.teacherId);
  const lessons = myGroupLessons(db, user.teacherId);
  const requests = myRequests(db, user.teacherId);
  const today = todayIL();
  const next = nextSchoolDay();

  return (
    <DemoShell nav={teacherNav} who={user.name}>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold">מבחנים ומטלות</h1>
          <p className="mt-1 text-muted">מוסיפים בקלות מבחן, עבודה להגשה או אירוע, ומצרפים חומר ותרגולים. זה מופיע מיד בלוח של התלמידים, והם לוחצים כדי לפתוח את החומר.</p>
        </div>
        {sp.get("sent") && <Notice tone="success">נוסף למערכת! התלמידים כבר רואים את זה, ויכולים ללחוץ כדי לפתוח את החומר והתרגולים.</Notice>}
        {sp.get("cancelled") && <Notice tone="info">הבקשה בוטלה.</Notice>}
        <Card>
          <TaskForm groups={groups} lessons={lessons} bells={BELLS} today={today} defaultDate={next} />
        </Card>
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">הבקשות שלי</h2>
          {requests.length === 0 ? <Empty>עוד לא נשלחו בקשות.</Empty> : (
            <div className="flex flex-col gap-2">
              {requests.map((r) => {
                const st = STATUS[r.status] ?? STATUS.pending;
                const kind = EVENT_KINDS[r.kind];
                const when = eventWhen(r);
                return (
                  <Card key={r.id} className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold"><span aria-hidden>{kind.icon} </span>{r.title} <span className="font-normal text-muted">· {r.classes}</span></p>
                      <p className="text-sm text-muted">{weekdayName(r.date)} {formatShort(r.date)}{when ? ` · ${when}` : ""}</p>
                      {r.details && <p className="mt-1 whitespace-pre-line text-sm">{detailsSummary(r.details)}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={st.tone}>{st.label}</Badge>
                      {r.status === "pending" && (
                        <button type="button" onClick={() => router.push(cancelTask(r.id))} className={btnGhostSm}>ביטול</button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </DemoShell>
  );
}
