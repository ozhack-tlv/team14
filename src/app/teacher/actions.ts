"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { addDays, currentOrNextSchoolDay, formatShort, isSchoolDay, nextSchoolDay, schoolYear, todayIL } from "@/lib/dates";
import { requireTeacher } from "@/lib/auth";
import { DECLINE_REASONS } from "@/lib/substitution";
import { alertAfter, alertStaff, notifyAdmins } from "@/lib/push";

const REASONS = ["sick", "child_sick", "reserve", "other"] as const;

// A teacher can only report/cancel for THEMSELVES: the id comes from the server session.
export async function reportAbsence(formData: FormData) {
  const user = await requireTeacher();
  const uid = user.teacherId;
  const when = String(formData.get("when"));
  const reason = String(formData.get("reason"));
  // On an error, send the choices back so the form keeps them (the private note is not put in the URL).
  const keep = new URLSearchParams();
  for (const k of ["when", "date", "days", "hours", "from", "to", "reason", "open"]) { const v = formData.get(k); if (typeof v === "string" && v) keep.set(k, v.slice(0, 20)); }
  const fail = (code: string): never => redirect(`/teacher/absence?error=${code}&${keep.toString()}`);
  if (!REASONS.includes(reason as (typeof REASONS)[number])) fail("reason");
  const note = String(formData.get("note") ?? "").trim().slice(0, 300) || null;

  if (reason === "other" && (note ?? "").length < 2) fail("note");
  const start = when === "today" ? currentOrNextSchoolDay() : when === "tomorrow" ? nextSchoolDay() : String(formData.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || Number.isNaN(Date.parse(start))) fail("date");
  if (start < todayIL()) fail("past");
  if (!isSchoolDay(start)) fail("noschool");
  const days = Math.min(30, Math.max(1, Number(formData.get("days") ?? 1) || 1));
  const openEnded = reason === "reserve" && formData.get("open") === "on";
  const count = openEnded ? 10 : days; // open-ended: active for the next 10 school days, renew when needed

  let from = 0, to = 10;
  if (formData.get("hours") === "range") {
    from = Number(formData.get("from")); to = Number(formData.get("to"));
    if (!(Number.isInteger(from) && Number.isInteger(to) && from >= 0 && to <= 10 && from <= to)) fail("hours");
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
  const REASON_HE: Record<string, string> = { sick: "מחלה", child_sick: "מחלת ילד/ה", reserve: "מילואים", other: "אחר" };
  if (dates.length)
    await notifyAdmins(`דיווח היעדרות: ${user.name}`, `${REASON_HE[reason] ?? reason}, ${formatShort(dates[0])}${dates.length > 1 ? ` עד ${formatShort(dates[dates.length - 1])}` : ""}${from > 0 || to < 10 ? `, שעות ${from}–${to}` : ""}`);
  const late = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()) >= "20:00" && dates[0] === nextSchoolDay();
  revalidatePath("/teacher");
  revalidatePath("/admin");
  revalidatePath("/admin/absences");
  redirect(late ? "/teacher?reported=late" : "/teacher?reported=1");
}

export async function cancelAbsence(formData: FormData) {
  const { teacherId: uid, name } = await requireTeacher();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  const [a] = await sql`update absences set status = 'cancelled' where id = ${id} and teacher_id = ${uid} and status = 'active'
                        returning date::text as date`;
  // the admin may already have arranged a substitute: tell them the teacher is coming after all
  if (a && a.date >= todayIL())
    await notifyAdmins(`ביטול היעדרות: ${name}`, `${name} מגיע/ה בכל זאת ב־${formatShort(a.date as string)}. אם שובץ מחליף, אפשר להחזיר את השיעור בלוח הבקרה.`);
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

// Two "choice" vacation days per school year, requested at least 7 days ahead.
export async function requestVacation(formData: FormData) {
  const { teacherId, name } = await requireTeacher();
  const date = String(formData.get("date") ?? "");
  const go = (e: string) => redirect(`/teacher/vacation?${e}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isSchoolDay(date)) go("err=" + encodeURIComponent("תאריך לא תקין."));
  if (date < addDays(todayIL(), 7)) go("err=" + encodeURIComponent("צריך לבקש לפחות שבוע מראש."));
  const y = schoolYear(date);
  const [{ n }] = await sql`select count(*)::int as n from vacation_requests where teacher_id = ${teacherId}
    and status in ('pending','approved') and date between ${y.from}::date and ${y.to}::date`;
  if (n >= 2) go("err=" + encodeURIComponent("כבר ניצלת את שני ימי הבחירה של השנה."));
  const [dup] = await sql`select 1 from vacation_requests where teacher_id = ${teacherId} and date = ${date} and status in ('pending','approved')`;
  if (dup) go("err=" + encodeURIComponent("כבר ביקשת את התאריך הזה."));
  await sql`insert into vacation_requests (teacher_id, date) values (${teacherId}, ${date})`;
  await notifyAdmins(`בקשת יום בחירה: ${name}`, `התאריך: ${formatShort(date)}. מחכה לאישור בעמוד המורים.`);
  revalidatePath("/teacher/vacation");
  go("msg=" + encodeURIComponent("הבקשה נשלחה להנהלה."));
}

export async function cancelVacation(formData: FormData) {
  const { teacherId } = await requireTeacher();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  const [r] = await sql`update vacation_requests set status = 'cancelled'
    where id = ${id} and teacher_id = ${teacherId} and status in ('pending','approved') and date >= ${addDays(todayIL(), 1)}::date
    returning date::text as date`;
  if (r) await sql`update absences set status = 'cancelled' where teacher_id = ${teacherId} and date = ${r.date} and reason = 'vacation' and status = 'active'`;
  revalidatePath("/teacher/vacation");
}


// The teacher cannot take a substitution: the admin is told why and picks someone else.
export async function declineSubstitution(formData: FormData) {
  const { teacherId, name } = await requireTeacher();
  const lessonId = String(formData.get("lessonId") ?? "");
  const date = String(formData.get("date") ?? "");
  const reason = String(formData.get("reason") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 400);
  const go = (q: string) => redirect(`/teacher?${q}`);
  if (!/^les_[a-z0-9]+$/.test(lessonId) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !DECLINE_REASONS.includes(reason)) go("declineErr=" + encodeURIComponent("הפרטים לא תקינים."));
  if (note.length < 3) go("declineErr=" + encodeURIComponent("צריך להסביר למה אי אפשר, כדי שההנהלה תוכל למצוא מחליף אחר."));
  const [row] = await sql`
    select dl.period, s.name as subject, (select string_agg(distinct c.name, ', ') from lesson_classes lc join classes c on c.id = lc.class_id where lc.lesson_id = l.id) as classes
    from daily_lessons dl join schedule_versions v on v.id = dl.version_id and v.date = ${date}::date and v.status in ('published','draft')
    join lessons l on l.id = dl.lesson_id join subjects s on s.id = l.subject_id
    where dl.lesson_id = ${lessonId} and dl.teacher_id = ${teacherId} and dl.status = 'substitute' and dl.period is not null limit 1`;
  if (!row) go("declineErr=" + encodeURIComponent("מילוי המקום הזה כבר לא משויך אליך."));
  await sql`insert into substitution_declines (teacher_id, lesson_id, date, period, subject, class_names, reason, note)
            values (${teacherId}, ${lessonId}, ${date}, ${row.period}, ${row.subject}, ${row.classes ?? ""}, ${reason}, ${note})
            on conflict do nothing`;
  await sql`insert into notifications (teacher_id, title, body)
            select teacher_id, ${"מורה לא יכול/ה למלא מקום: " + name}, ${`${row.subject} ${row.classes ?? ""}, שעה ${row.period}, ${date.split("-").reverse().join(".")}. סיבה: ${reason}. ${note}`}
            from app_users where is_admin and status = 'active'`;
  alertAfter(alertStaff);
  revalidatePath("/teacher");
  revalidatePath("/admin");
  go("declined=1");
}

// Back from open-ended reserve duty: cancel the remaining reserve days from the given date on.
export async function returnFromReserve(formData: FormData) {
  const { teacherId, name } = await requireTeacher();
  const from = String(formData.get("from") ?? "");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(from) && from >= todayIL() ? from : todayIL();
  const back = await sql`update absences set status = 'cancelled' where teacher_id = ${teacherId} and reason = 'reserve' and status = 'active' and date >= ${date}::date
                         returning id`;
  if (back.length) await notifyAdmins(`חזרה ממילואים: ${name}`, `${name} חוזר/ת ללמד מ־${formatShort(date)}. אם שובצו מחליפים, אפשר להחזיר את השיעורים בלוח הבקרה.`);
  revalidatePath("/teacher");
  redirect("/teacher?returned=1");
}

// Permanent timetable changes go through the admin: the teacher sends a request, the admin applies it.
export async function requestTimetableChange(formData: FormData) {
  const { name } = await requireTeacher();
  const day = Number(formData.get("day")), period = Number(formData.get("period"));
  const text = String(formData.get("text") ?? "").trim().slice(0, 300);
  if (!(Number.isInteger(day) && day >= 0 && day <= 5 && Number.isInteger(period) && period >= 1 && period <= 10))
    redirect("/teacher/week?reqErr=" + encodeURIComponent("יום או שעה לא תקינים."));
  if (text.length < 5) redirect("/teacher/week?reqErr=" + encodeURIComponent("כתבו בקצרה מה צריך לשנות."));
  const days = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי"];
  await sql`insert into notifications (teacher_id, title, body)
            select teacher_id, ${"בקשת שינוי קבוע: " + name}, ${`יום ${days[day]}, שעה ${period}: ${text}`}
            from app_users where is_admin and status = 'active'`;
  alertAfter(alertStaff);
  redirect("/teacher/week?requested=1");
}
