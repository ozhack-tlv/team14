"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { isSchoolDay, todayIL } from "@/lib/dates";
import { requireAdmin } from "@/lib/auth";
import { alertAfter, alertStaff } from "@/lib/push";
import { ADMIN_KINDS, EVENT_KINDS, isTime, type EventKind } from "@/lib/eventKinds";

type Result = { error: string } | undefined;
const text = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);
const backTo = (fd: FormData) => { const b = String(fd.get("back") ?? ""); return b.startsWith("/admin") ? b : "/admin/events"; };
const withMsg = (url: string, k: "msg" | "err", m: string) => `${url}${url.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(m)}`;

/** The admin adds an extra lesson or an event, at any time of day. Visible to students right away. */
export async function addEvent(fd: FormData): Promise<Result> {
  await requireAdmin();
  const kind = String(fd.get("kind"));
  if (!ADMIN_KINDS.includes(kind as (typeof ADMIN_KINDS)[number])) return { error: "בחרו אם זה שיעור או אירוע." };
  const title = text(fd, "title", 80);
  if (title.length < 2) return { error: "כתבו שם קצר, למשל \"תגבור במתמטיקה\" או \"טקס\"." };
  const date = String(fd.get("date"));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return { error: "בחרו תאריך." };
  if (date < todayIL()) return { error: "התאריך כבר עבר. בחרו היום או תאריך עתידי." };
  if (!isSchoolDay(date)) return { error: "בשבת אין לימודים. בחרו יום אחר." };

  const allDay = kind === "event" && fd.get("allday") === "on";
  const starts = allDay ? null : String(fd.get("starts") ?? "");
  const ends = allDay ? null : String(fd.get("ends") ?? "");
  if (!allDay) {
    if (!isTime(starts!) || !isTime(ends!)) return { error: kind === "lesson" ? "לשיעור צריך שעת התחלה ושעת סיום." : "בחרו שעת התחלה ושעת סיום, או סמנו \"כל היום\"." };
    if (ends! <= starts!) return { error: "שעת הסיום צריכה להיות אחרי שעת ההתחלה." };
  }

  const scope = String(fd.get("scope"));
  if (!["school", "grades", "classes"].includes(scope)) return { error: "בחרו למי זה מיועד." };
  const picked = fd.getAll("t").map(String);
  const targets = scope === "school" ? []
    : scope === "grades" ? ((await sql`select id from grades where id = any(${picked}::text[])`) as { id: string }[]).map((r) => r.id)
    : ((await sql`select id from classes where id = any(${picked}::text[])`) as { id: string }[]).map((r) => r.id);
  if (scope !== "school" && targets.length === 0) return { error: scope === "grades" ? "סמנו לפחות שכבה אחת." : "סמנו לפחות כיתה אחת." };

  const teacherRaw = String(fd.get("teacher") ?? "");
  const [teacher] = teacherRaw ? await sql`select id from teachers where id = ${teacherRaw} and active` : [];
  const room = text(fd, "room", 40);
  const details = text(fd, "details", 300);

  await sql`insert into school_events (kind, title, details, date, starts, ends, scope, target_ids, teacher_id, room, status)
            values (${kind}, ${title}, ${details}, ${date}, ${starts}, ${ends}, ${scope}, ${targets}::text[], ${(teacher?.id as string) ?? null}, ${room}, 'approved')`;
  revalidatePath("/student");
  revalidatePath("/admin/events");
  // Keep the same class picked for the next addition, so it never silently falls back to "the whole school".
  const keepClass = scope === "classes" && targets.length === 1 ? `&class=${targets[0]}` : "";
  redirect(withMsg(`/admin/events?date=${date}${keepClass}`, "msg", `${EVENT_KINDS[kind as EventKind].text} "${title}" נוסף, והתלמידים כבר רואים אותו.`));
}

/** Approve or reject a teacher's request (test / assignment / other). The teacher gets an update. */
export async function decideEvent(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get("id"));
  const approve = fd.get("approve") === "1";
  const note = text(fd, "note", 200);
  const back = backTo(fd);
  if (!Number.isInteger(id)) redirect(back);
  const [r] = await sql`update school_events set status = ${approve ? "approved" : "rejected"}, admin_note = ${note}
                        where id = ${id} and status = 'pending'
                        returning requested_by, kind, title, to_char(date, 'DD.MM') as d`;
  if (!r) redirect(withMsg(back, "err", "הבקשה כבר טופלה."));
  const what = `${EVENT_KINDS[r.kind as EventKind].text}: ${r.title}, ${r.d}`;
  if (r.requested_by) {
    await sql`insert into notifications (teacher_id, title, body)
              values (${r.requested_by}, ${approve ? "הבקשה אושרה ונוספה למערכת" : "הבקשה לא אושרה"}, ${what + (note ? `. ${note}` : "")})`;
  }
  alertAfter(alertStaff);
  revalidatePath("/student");
  revalidatePath("/admin");
  revalidatePath("/admin/events");
  redirect(withMsg(back, "msg", approve ? `אושר. ${what} מופיע עכשיו אצל התלמידים.` : "הבקשה נדחתה והמורה קיבל/ה עדכון."));
}

/** Remove a lesson / event / approved test from the timetable. */
export async function removeEvent(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get("id"));
  const back = backTo(fd);
  if (!Number.isInteger(id)) redirect(back);
  const [r] = await sql`update school_events set status = 'cancelled' where id = ${id} and status in ('approved', 'pending')
                        returning requested_by, kind, title, to_char(date, 'DD.MM') as d`;
  if (r?.requested_by) {
    await sql`insert into notifications (teacher_id, title, body)
              values (${r.requested_by}, ${"ההנהלה הסירה פריט מהמערכת"}, ${`${EVENT_KINDS[r.kind as EventKind].text}: ${r.title}, ${r.d}`})`;
  }
  alertAfter(alertStaff);
  revalidatePath("/student");
  revalidatePath("/admin/events");
  redirect(withMsg(back, "msg", "הוסר מהמערכת."));
}
