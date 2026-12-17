"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { addDays, currentOrNextSchoolDay, isSchoolDay, nextSchoolDay, todayIL } from "@/lib/dates";
import { requireTeacher } from "@/lib/auth";

const REASONS = ["sick", "child_sick", "reserve", "other"] as const;

// A teacher can only report/cancel for THEMSELVES: the id comes from the server session.
export async function reportAbsence(formData: FormData) {
  const user = await requireTeacher();
  const uid = user.teacherId;
  const when = String(formData.get("when"));
  const reason = String(formData.get("reason"));
  if (!REASONS.includes(reason as (typeof REASONS)[number])) redirect("/teacher/absence?error=reason");
  const note = String(formData.get("note") ?? "").trim().slice(0, 300) || null;

  const start = when === "today" ? currentOrNextSchoolDay() : when === "tomorrow" ? nextSchoolDay() : String(formData.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || start < todayIL()) redirect("/teacher/absence?error=date");
  const days = Math.min(30, Math.max(1, Number(formData.get("days") ?? 1) || 1));
  const openEnded = reason === "reserve" && formData.get("open") === "on";
  const count = openEnded ? 10 : days; // open-ended: active for the next 10 school days, renew when needed

  let from = 0, to = 10;
  if (formData.get("hours") === "range") {
    from = Number(formData.get("from")); to = Number(formData.get("to"));
    if (!(from >= 0 && to <= 10 && from <= to)) redirect("/teacher/absence?error=hours");
  }

  const dates: string[] = [];
  for (let d = start, n = 0; n < count && dates.length < 60; d = addDays(d, 1)) {
    if (!isSchoolDay(d)) continue;
    dates.push(d); n++;
  }
  for (const date of dates) {
    await sql`update absences set status = 'cancelled' where teacher_id = ${uid} and date = ${date} and status = 'active'`;
    await sql`insert into absences (teacher_id, date, period_from, period_to, reason, note)
              values (${uid}, ${date}, ${from}, ${to}, ${reason}, ${note})`;
  }
  const late = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()) >= "20:00" && dates[0] === nextSchoolDay();
  revalidatePath("/teacher");
  redirect(late ? "/teacher?reported=late" : "/teacher?reported=1");
}

export async function cancelAbsence(formData: FormData) {
  const { teacherId: uid } = await requireTeacher();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  await sql`update absences set status = 'cancelled' where id = ${id} and teacher_id = ${uid}`;
  revalidatePath("/teacher");
}

// Availability: periods in which the teacher can NOT be scheduled (never auto-assigned there).
export async function saveAvailability(formData: FormData) {
  const { teacherId } = await requireTeacher();
  const blocked = formData.getAll("blocked").map(String).filter((v) => /^[0-5]:([0-9]|10)$/.test(v));
  await sql`delete from teacher_unavailability where teacher_id = ${teacherId}`;
  if (blocked.length)
    await sql`insert into teacher_unavailability (teacher_id, day, period)
              select ${teacherId}, split_part(v, ':', 1)::int, split_part(v, ':', 2)::int from unnest(${blocked}::text[]) as v`;
  revalidatePath("/teacher/availability");
  redirect("/teacher/availability?saved=1");
}

export async function markNotificationsRead() {
  const { teacherId } = await requireTeacher();
  await sql`update notifications set read_at = now() where teacher_id = ${teacherId} and read_at is null`;
  revalidatePath("/teacher/notifications");
}
