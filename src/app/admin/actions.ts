"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { isSchoolDay } from "@/lib/dates";
import { requireAdmin } from "@/lib/auth";
import { computeDraft, publishVersion } from "@/lib/schedule/run";

const validDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && isSchoolDay(d);

export async function recompute(formData: FormData) {
  await requireAdmin();
  const date = String(formData.get("date"));
  if (!validDate(date)) redirect("/admin");
  // Never replace an existing draft or published day: manual edits would be lost.
  const existing = await sql`select 1 from schedule_versions where date = ${date} and status in ('draft', 'published') limit 1`;
  if (existing.length) redirect(`/admin?date=${date}`);
  await computeDraft(date);
  revalidatePath("/admin");
  redirect(`/admin?date=${date}&computed=1`);
}

export async function publish(formData: FormData) {
  await requireAdmin();
  const date = String(formData.get("date"));
  const res = await publishVersion(Number(formData.get("version")));
  revalidatePath("/admin");
  revalidatePath("/student");
  const back = String(formData.get("back") ?? "");
  if (back.startsWith("/admin/schedules?")) {
    const u = new URLSearchParams(back.split("?")[1]);
    u.delete("msg"); u.delete("err");
    u.set(res.ok ? "msg" : "err", res.ok ? "המערכת פורסמה לתלמידים ולמורים." : res.error);
    redirect(`/admin/schedules?${u.toString()}`);
  }
  redirect(`/admin?date=${date}${res.ok ? "&published=1" : "&error=" + encodeURIComponent(res.error)}`);
}

export async function savePolicy(formData: FormData) {
  await requireAdmin();
  const division = String(formData.get("division"));
  if (division !== "middle" && division !== "high") return;
  const on = (k: string) => formData.get(k) === "on";
  const maxPeriod = Math.min(10, Math.max(1, Number(formData.get("max_period")) || 7));
  await sql`update division_policies set allow_substitution = ${on("sub")}, allow_early_release = ${on("early")},
            allow_late_start = ${on("late")}, max_period = ${maxPeriod}, updated_at = now() where division_id = ${division}`;
  revalidatePath("/admin/settings");
  redirect("/admin/settings?saved=1");
}

// ---------- lesson editing ----------
import { applyDayEdit, applyWeeklyEdit, toggleLock, type Edit, type WeeklyEdit } from "@/lib/schedule/edit";

const LESSON = /^les_[a-f0-9]{10}$/;
const TEACHER = /^tch_[a-f0-9]{10}$/;
const ROOM = /^room_[a-f0-9]{10}$/;

function backUrl(raw: string, key: "msg" | "err", value: string) {
  const safe = raw.startsWith("/admin/") ? raw : "/admin/schedules";
  const u = new URL(safe, "http://x");
  u.searchParams.delete("msg"); u.searchParams.delete("err");
  u.searchParams.set(key, value);
  return u.pathname + u.search;
}

export async function editLessonAction(formData: FormData) {
  await requireAdmin();
  const back = String(formData.get("back") ?? "");
  const op = String(formData.get("op"));
  const scope = formData.get("scope") === "weekly" ? "weekly" : "day";
  const date = String(formData.get("date") ?? "");
  const lessonId = String(formData.get("lessonId") ?? "");
  const withId = String(formData.get("withLessonId") ?? "");
  const teacherId = String(formData.get("teacherId") ?? "");
  const roomRaw = String(formData.get("roomId") ?? "");
  const period = Number(formData.get("period"));
  const fail = (m: string) => redirect(backUrl(back, "err", m));
  if (!LESSON.test(lessonId)) fail("שיעור לא תקין.");
  if (scope === "day" && !validDate(date)) fail("תאריך לא תקין.");
  if (op === "lock") { await toggleLock(lessonId); revalidatePath("/admin/schedules"); redirect(backUrl(back, "msg", "מצב הנעילה עודכן.")); }

  let result;
  if (scope === "weekly") {
    let e: WeeklyEdit | null = null;
    if (op === "teacher" && TEACHER.test(teacherId)) e = { kind: "teacher", lessonId, teacherId };
    else if (op === "room") e = { kind: "room", lessonId, roomId: ROOM.test(roomRaw) ? roomRaw : null };
    else if (op === "move" && period >= 1 && period <= 10) e = { kind: "move", lessonId, period };
    else if (op === "swap" && LESSON.test(withId)) e = { kind: "swap", lessonId, withLessonId: withId };
    if (!e) fail("פעולה זו אינה זמינה כשינוי קבוע.");
    result = await applyWeeklyEdit(e!);
  } else {
    let e: Edit | null = null;
    if ((op === "substitute" || op === "teacher") && TEACHER.test(teacherId)) e = { kind: "substitute", lessonId, teacherId };
    else if (op === "room") e = { kind: "room", lessonId, roomId: ROOM.test(roomRaw) ? roomRaw : null };
    else if (op === "move" && period >= 1 && period <= 10) e = { kind: "move", lessonId, period };
    else if (op === "swap" && LESSON.test(withId)) e = { kind: "swap", lessonId, withLessonId: withId };
    else if (op === "cancel") e = { kind: "cancel", lessonId };
    else if (op === "restore") e = { kind: "restore", lessonId };
    else if (op === "note") e = { kind: "note", lessonId, note: String(formData.get("note") ?? "") };
    if (!e) fail("פעולה לא תקינה.");
    result = await applyDayEdit(date, e!);
  }
  revalidatePath("/admin/schedules");
  revalidatePath("/admin");
  if (!result.ok) redirect(backUrl(back, "err", result.errors.join(" ")));
  redirect(backUrl(back, "msg", result.message));
}

// Drag & drop (desktop): move one lesson to another period for the shown date.
export async function moveLessonDnD(date: string, lessonId: string, period: number): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  if (!validDate(date) || !LESSON.test(lessonId) || !(period >= 1 && period <= 10)) return { ok: false, message: "בקשה לא תקינה." };
  const r = await applyDayEdit(date, { kind: "move", lessonId, period });
  revalidatePath("/admin/schedules");
  return r.ok ? { ok: true, message: r.message } : { ok: false, message: r.errors.join(" ") };
}
