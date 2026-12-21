"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { addDays, formatShort, isSchoolDay, todayIL } from "@/lib/dates";
import { requireTeacher } from "@/lib/auth";
import { EVENT_KINDS, TEACHER_KINDS, type EventKind } from "@/lib/eventKinds";
import { notifyAdmins } from "@/lib/push";
import { packDetails } from "@/lib/eventMaterials";

type Result = { error: string } | undefined;

/** A teacher asks to add a test / assignment / other for one of THEIR groups. It waits for the admin. */
export async function requestTask(fd: FormData): Promise<Result> {
  const { teacherId: uid, name } = await requireTeacher();
  const kind = String(fd.get("kind"));
  if (!TEACHER_KINDS.includes(kind as (typeof TEACHER_KINDS)[number])) return { error: "בחרו מה מוסיפים: מבחן, עבודה להגשה או אחר." };
  const what = String(fd.get("what") ?? "").trim().slice(0, 60);
  if (kind === "other" && what.length < 2) return { error: "כתבו בקצרה מה זה, למשל \"בוחן קצר\" או \"הצגת פרויקט\"." };

  const groupId = String(fd.get("group") ?? "");
  const [g] = await sql`
    select g.id, coalesce(s.name, g.name) as subject from study_groups g left join subjects s on s.id = g.subject_id
    where g.id = ${groupId} and (g.teacher_id = ${uid} or exists (select 1 from lessons l where l.group_id = g.id and l.teacher_id = ${uid} and l.is_active))`;
  if (!g) return { error: "בחרו קבוצה מהקבוצות שלך." };

  const date = String(fd.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return { error: kind === "assignment" ? "בחרו תאריך הגשה." : "בחרו תאריך." };
  if (date < todayIL()) return { error: "התאריך כבר עבר. בחרו היום או תאריך עתידי." };
  if (date > addDays(todayIL(), 365)) return { error: "אפשר לבקש עד שנה קדימה." };
  if (!isSchoolDay(date)) return { error: "בשבת אין לימודים. בחרו יום אחר." };

  const periodRaw = kind === "assignment" ? "" : String(fd.get("period") ?? "");
  const period = periodRaw === "" ? null : Number(periodRaw);
  let starts: string | null = null, ends: string | null = null;
  if (period !== null) {
    const [b] = await sql`select starts, ends from bell_times where period = ${period}`;
    if (!Number.isInteger(period) || !b) return { error: "בחרו שעה מהרשימה." };
    starts = (b.starts as string).slice(0, 5); ends = (b.ends as string).slice(0, 5);
  }

  const title = kind === "other" ? `${what} (${g.subject as string})` : (g.subject as string);
  // The note, the study material and the practice items share the existing details column (no schema change).
  const details = packDetails(String(fd.get("details") ?? "").slice(0, 300), String(fd.get("material") ?? "").slice(0, 800), String(fd.get("practice") ?? "").slice(0, 800));
  const classes = ((await sql`select class_id from study_group_classes where group_id = ${groupId}`) as { class_id: string }[]).map((r) => r.class_id);
  const [dup] = await sql`select 1 from school_events where requested_by = ${uid} and group_id = ${groupId} and date = ${date} and kind = ${kind}
                          and status in ('pending', 'approved') limit 1`;
  if (dup) return { error: "כבר שלחת בקשה כזו לקבוצה הזו באותו יום. אפשר לבטל אותה למטה ולשלוח חדשה." };

  await sql`insert into school_events (kind, title, details, date, starts, ends, period, scope, target_ids, group_id, teacher_id, requested_by, status)
            values (${kind}, ${title}, ${details}, ${date}, ${starts}, ${ends}, ${period}, 'classes', ${classes}::text[], ${groupId}, ${uid}, ${uid}, 'pending')`;
  await notifyAdmins(`בקשה לאישור: ${name}`, `${EVENT_KINDS[kind as EventKind].text}: ${title}, ${formatShort(date)}`);
  revalidatePath("/teacher/tasks");
  revalidatePath("/admin");
  revalidatePath("/admin/events");
  redirect("/teacher/tasks?sent=1");
}

/** The teacher withdraws their own request (pending or already approved). */
export async function cancelTask(fd: FormData) {
  const { teacherId: uid } = await requireTeacher();
  const id = Number(fd.get("id"));
  if (Number.isInteger(id)) {
    await sql`update school_events set status = 'cancelled' where id = ${id} and requested_by = ${uid} and status in ('pending', 'approved')`;
    revalidatePath("/student");
    revalidatePath("/admin/events");
  }
  revalidatePath("/teacher/tasks");
  redirect("/teacher/tasks?removed=1");
}
