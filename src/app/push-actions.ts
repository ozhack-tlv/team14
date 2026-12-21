"use server";

import { cookies } from "next/headers";
import { sql } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { alertTest } from "@/lib/push";
import { allowedEndpoint } from "@/lib/pushText";

// A device's alert address. "student" = follows the class chosen on this device; "staff" = follows the logged-in teacher/admin.
export type PushJSON = { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
export type Who = "student" | "staff";

async function target(who: Who): Promise<{ classId: string; groupIds: string[] } | { teacherId: string } | null> {
  if (who === "staff") {
    const u = await getUser();
    return u ? { teacherId: u.teacherId } : null;
  }
  const store = await cookies();
  const classId = store.get("sf_class")?.value;
  if (!classId) return null;
  return { classId, groupIds: (store.get("sf_groups")?.value ?? "").split(",").filter(Boolean) };
}

function valid(sub: PushJSON): sub is { endpoint: string; keys: { p256dh: string; auth: string } } {
  return !!sub?.endpoint && allowedEndpoint(sub.endpoint) &&
    typeof sub.keys?.p256dh === "string" && sub.keys.p256dh.length < 200 && typeof sub.keys?.auth === "string" && sub.keys.auth.length < 100;
}

/** Turn alerts on for this device (after the browser asked the user and they allowed it). */
export async function enablePush(sub: PushJSON, who: Who): Promise<{ ok: boolean; error?: string }> {
  if (!valid(sub)) return { ok: false, error: "הדפדפן הזה לא תומך בהתראות." };
  const t = await target(who);
  if (!t) return { ok: false, error: who === "staff" ? "צריך להתחבר מחדש." : "צריך לבחור כיתה קודם." };
  const { endpoint, keys } = sub;
  if ("teacherId" in t)
    await sql`insert into push_subscriptions (endpoint, p256dh, auth, teacher_id) values (${endpoint}, ${keys.p256dh}, ${keys.auth}, ${t.teacherId})
              on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, teacher_id = excluded.teacher_id, updated_at = now()`;
  else
    await sql`insert into push_subscriptions (endpoint, p256dh, auth, class_id, group_ids) values (${endpoint}, ${keys.p256dh}, ${keys.auth}, ${t.classId}, ${t.groupIds}::text[])
              on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, class_id = excluded.class_id,
              group_ids = excluded.group_ids, updated_at = now()`;
  return { ok: true };
}

/** Is this device getting alerts for `who`? If so, keep its class / groups / teacher up to date. */
export async function syncPush(sub: PushJSON, who: Who): Promise<{ on: boolean }> {
  if (!valid(sub)) return { on: false };
  const [row] = await sql`select class_id, teacher_id from push_subscriptions where endpoint = ${sub.endpoint}`;
  if (!row || !(who === "staff" ? row.teacher_id : row.class_id)) return { on: false };
  await enablePush(sub, who);
  return { on: true };
}

/** Turn alerts off for `who`. Returns whether the device still gets other alerts (then the browser keeps its address). */
export async function disablePush(endpoint: string, who: Who): Promise<{ stillUsed: boolean }> {
  if (typeof endpoint !== "string" || !endpoint) return { stillUsed: false };
  if (who === "staff") await sql`update push_subscriptions set teacher_id = null where endpoint = ${endpoint}`;
  else await sql`update push_subscriptions set class_id = null, group_ids = '{}' where endpoint = ${endpoint}`;
  await sql`delete from push_subscriptions where endpoint = ${endpoint} and class_id is null and teacher_id is null`;
  const [left] = await sql`select 1 from push_subscriptions where endpoint = ${endpoint}`;
  return { stillUsed: !!left };
}

/** "Send me a test": one alert to this device only. */
export async function testPush(endpoint: string, who: Who): Promise<{ ok: boolean }> {
  if (typeof endpoint !== "string" || !endpoint) return { ok: false };
  const u = who === "staff" ? await getUser() : null;
  return { ok: await alertTest(endpoint, !u ? "/student" : u.adminOnly ? "/admin" : "/teacher/notifications") };
}
