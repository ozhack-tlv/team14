"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { isSchoolDay } from "@/lib/dates";
import { hashPassword, initialPassword } from "@/lib/password";
import { alertAfter, alertStaff } from "@/lib/push";

const TEACHER = /^tch_[a-f0-9]{10}$/;
const back = (path: string, key: "msg" | "err", v: string) => redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(v)}`);

export async function createTeacher(formData: FormData) {
  await requireAdmin();
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (name.length < 3) back("/admin/teachers", "err", "יש להזין שם מלא.");
  const divisions = formData.getAll("division").map(String).filter((d) => d === "middle" || d === "high");
  if (!divisions.length) back("/admin/teachers", "err", "יש לבחור לפחות חטיבה אחת.");
  const [dup] = await sql`select 1 from app_users where username = ${name}`;
  if (dup) back("/admin/teachers", "err", "כבר קיים משתמש עם השם הזה. הוסיפו תו מבדיל לשם.");
  const id = "tch_" + createHash("sha1").update(name + randomBytes(8).toString("hex")).digest("hex").slice(0, 10);
  await sql`insert into teachers (id, full_name) values (${id}, ${name})`;
  for (const d of divisions) await sql`insert into teacher_divisions (teacher_id, division_id) values (${id}, ${d})`;
  await sql`insert into app_users (teacher_id, role, username, password_hash, must_change_password)
            values (${id}, 'teacher', ${name}, ${hashPassword(initialPassword(name))}, true)`;
  revalidatePath("/admin/teachers");
  back("/admin/teachers", "msg", `נוצר חשבון ל${name}. סיסמה ראשונית: admin ואחריו השם ללא רווחים.`);
}

export async function resetTeacherPassword(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("teacherId"));
  if (!TEACHER.test(id)) return;
  const [u] = await sql`select id, username from app_users where teacher_id = ${id}`;
  if (!u) return;
  await sql`update app_users set password_hash = ${hashPassword(initialPassword(u.username as string))}, must_change_password = true, status = 'pending_activation' where id = ${u.id as number}`;
  await sql`delete from sessions where user_id = ${u.id as number}`;
  back("/admin/teachers", "msg", `הסיסמה של ${u.username} אופסה לסיסמה הראשונית. בכניסה הבאה תתבקש לבחור סיסמה חדשה.`);
}

export async function toggleTeacherActive(formData: FormData) {
  const me = await requireAdmin();
  const id = String(formData.get("teacherId"));
  if (!TEACHER.test(id)) return;
  if (id === me.teacherId) back("/admin/teachers", "err", "אי אפשר להשבית את החשבון שלך.");
  await sql`update teachers set active = not active where id = ${id}`;
  await sql`delete from sessions where user_id in (select id from app_users where teacher_id = ${id})`;
  revalidatePath("/admin/teachers");
}

export async function toggleAdminRole(formData: FormData) {
  const me = await requireAdmin();
  const id = String(formData.get("teacherId"));
  if (!TEACHER.test(id)) return;
  const [u] = await sql`select is_admin from app_users where teacher_id = ${id}`;
  if (u?.is_admin) {
    const [{ n }] = (await sql`select count(*)::int as n from app_users where is_admin`) as { n: number }[];
    if (n <= 1) back("/admin/teachers", "err", "חייב להישאר לפחות מנהל אחד.");
    if (id === me.teacherId) back("/admin/teachers", "err", "אי אפשר להסיר הרשאת ניהול מעצמך.");
  }
  await sql`update app_users set is_admin = not is_admin where teacher_id = ${id}`;
  revalidatePath("/admin/teachers");
}

export async function adminReportAbsence(formData: FormData) {
  await requireAdmin();
  const teacherId = String(formData.get("teacherId"));
  const date = String(formData.get("date"));
  const reason = String(formData.get("reason"));
  const all = formData.get("hours") !== "range";
  const from = all ? 0 : Number(formData.get("from"));
  const to = all ? 10 : Number(formData.get("to"));
  if (!TEACHER.test(teacherId) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !isSchoolDay(date) || !["sick", "child_sick", "reserve", "other"].includes(reason) || !(from >= 0 && to <= 10 && from <= to))
    back("/admin/absences", "err", "פרטי ההיעדרות לא תקינים.");
  await sql`update absences set status = 'cancelled' where teacher_id = ${teacherId} and date = ${date} and status = 'active'`;
  await sql`insert into absences (teacher_id, date, period_from, period_to, reason) values (${teacherId}, ${date}, ${from}, ${to}, ${reason})`;
  revalidatePath("/admin/absences");
  back(`/admin/absences?date=${date}`, "msg", "ההיעדרות נרשמה. השיעורים שלה מופיעים בלוח הבקרה תחת \"דורש טיפול\".");
}

export async function cancelAbsenceAdmin(formData: FormData) {
  await requireAdmin();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) await sql`update absences set status = 'cancelled' where id = ${id}`;
  revalidatePath("/admin/absences");
}

export async function setSickDays(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("teacherId"));
  const n = Number(formData.get("days"));
  if (!TEACHER.test(id) || !Number.isFinite(n) || n < 0 || n > 365) back("/admin/teachers", "err", "מספר ימי המחלה לא תקין.");
  await sql`update teachers set sick_days_allowed = ${Math.round(n * 2) / 2} where id = ${id}`;
  revalidatePath("/admin/teachers");
  back("/admin/teachers", "msg", "ימי המחלה עודכנו.");
}

export async function decideVacation(formData: FormData) {
  await requireAdmin();
  const id = Number(formData.get("id"));
  const approve = formData.get("approve") === "1";
  if (!Number.isInteger(id)) return;
  const [r] = await sql`update vacation_requests set status = ${approve ? "approved" : "rejected"}
                        where id = ${id} and status = 'pending' returning teacher_id, date::text as date`;
  if (!r) back("/admin/teachers", "err", "הבקשה כבר טופלה.");
  if (approve) {
    await sql`update absences set status = 'cancelled' where teacher_id = ${r.teacher_id} and date = ${r.date} and status = 'active'`;
    await sql`insert into absences (teacher_id, date, period_from, period_to, reason, note) values (${r.teacher_id}, ${r.date}, 0, 10, 'vacation', 'יום בחירה')`;
  }
  await sql`insert into notifications (teacher_id, title, body) values (${r.teacher_id}, ${approve ? "יום הבחירה אושר" : "בקשת יום הבחירה נדחתה"}, ${"התאריך: " + r.date})`;
  alertAfter(alertStaff);
  revalidatePath("/admin/teachers");
  back("/admin/teachers", "msg", approve ? "הבקשה אושרה והיעדרות נרשמה." : "הבקשה נדחתה.");
}

export async function markDeclineHandled(formData: FormData) {
  await requireAdmin();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) await sql`update substitution_declines set status = 'handled' where id = ${id}`;
  revalidatePath("/admin");
}
