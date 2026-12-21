import "server-only";
import { createECDH } from "node:crypto";
import { after } from "next/server";
import webpush from "web-push";
import { sql } from "@/lib/db";
import { addDays, dayIndex, formatShort, todayIL, weekdayName } from "@/lib/dates";
import { concerns, dayLabel, staffAlert, studentAlert, type AlertLesson } from "@/lib/pushText";

type Row = Record<string, unknown>;
const list = (v: unknown): string[] => (Array.isArray(v) ? (v as string[]) : typeof v === "string" ? v.replace(/[{}"]/g, "").split(",").filter(Boolean) : []);
type Sub = { endpoint: string; p256dh: string; auth: string };
type Payload = { title: string; body: string; url: string };

// One secret (VAPID_PRIVATE_KEY, from the environment). The public key is derived from it, so there is nothing else to set.
let keys: { publicKey: string } | null | undefined;
export function pushPublicKey(): string | null {
  if (keys === undefined) {
    const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
    keys = null;
    if (privateKey) {
      try {
        const ecdh = createECDH("prime256v1");
        ecdh.setPrivateKey(Buffer.from(privateKey, "base64url"));
        const publicKey = ecdh.getPublicKey().toString("base64url");
        webpush.setVapidDetails("https://ozhack-team14.vercel.app", publicKey, privateKey);
        keys = { publicKey };
      } catch {
        console.error("VAPID_PRIVATE_KEY is not a valid key; phone alerts are off.");
      }
    }
  }
  return keys?.publicKey ?? null;
}

async function send(subs: Sub[], payload: Payload) {
  if (!pushPublicKey()) return; // also loads the key into web-push
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 60 * 60 * 12, urgency: "high" });
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      // 404/410: the phone turned alerts off or the address expired. Forget it.
      if (code === 404 || code === 410) await sql`delete from push_subscriptions where endpoint = ${s.endpoint}`;
      else console.error("push failed", code ?? e);
    }
  }));
}

/** Runs after the response is sent, so publishing / saving is never slowed down by alerts. */
export function alertAfter(job: () => Promise<void>) {
  after(async () => {
    try {
      if (pushPublicKey()) await job();
    } catch (e) {
      console.error("alerts failed", e);
    }
  });
}

/**
 * Students: tell every device that follows a class about cancellations that are LIVE (published) for the date,
 * and about announced cancellations that were undone. Each change is announced once (table push_sent).
 */
export async function alertCancellations(date: string, today = todayIL()) {
  if (date < today) return;
  const [v] = (await sql`select id from schedule_versions where date = ${date} and status = 'published' order by id desc limit 1`) as Row[];
  if (!v) return;
  const cancelledIds = ((await sql`select lesson_id from daily_lessons where version_id = ${v.id as number} and status = 'cancelled'`) as Row[])
    .map((r) => r.lesson_id as string);
  const fresh = cancelledIds.length
    ? ((await sql`insert into push_sent (date, lesson_id) select ${date}::date, unnest(${cancelledIds}::text[])
                  on conflict do nothing returning lesson_id`) as Row[]).map((r) => r.lesson_id as string)
    : [];
  const undone = ((await sql`delete from push_sent where date = ${date}::date and not (lesson_id = any(${cancelledIds}::text[]))
                              returning lesson_id`) as Row[]).map((r) => r.lesson_id as string);
  if (!fresh.length && !undone.length) return;

  const ids = [...fresh, ...undone];
  const info = (await sql`
    select l.id, l.period, s.name as subject, l.group_id, coalesce(sg.kind = 'whole_class', false) as whole_class,
           array_agg(lc.class_id) as class_ids, dl.period as now_period
    from lessons l join subjects s on s.id = l.subject_id join lesson_classes lc on lc.lesson_id = l.id
    left join study_groups sg on sg.id = l.group_id
    left join daily_lessons dl on dl.version_id = ${v.id as number} and dl.lesson_id = l.id
    where l.id = any(${ids}::text[])
    group by l.id, s.name, sg.kind, dl.period`) as Row[];
  const lesson = new Map<string, AlertLesson>(info.map((r) => [r.id as string, {
    lessonId: r.id as string, period: r.period as number, subject: r.subject as string, groupId: r.group_id as string | null,
    wholeClass: r.whole_class as boolean, classIds: list(r.class_ids), nowPeriod: r.now_period as number | null,
  }]));
  const cancelled = fresh.map((id) => lesson.get(id)).filter((l): l is AlertLesson => !!l);
  const restored = undone.map((id) => lesson.get(id)).filter((l): l is AlertLesson => !!l);
  const classIds = [...new Set([...cancelled, ...restored].flatMap((l) => l.classIds))];

  const [devices, groupRows] = await Promise.all([
    sql`select endpoint, p256dh, auth, class_id, group_ids from push_subscriptions where class_id = any(${classIds}::text[])`,
    sql`select lc.class_id, l.period, l.group_id from lessons l join lesson_classes lc on lc.lesson_id = l.id
        where l.is_active and l.day = ${dayIndex(date)} and l.group_id is not null and lc.class_id = any(${classIds}::text[])`,
  ]);
  const groups = new Map<string, string[]>();
  for (const g of groupRows as Row[]) {
    const k = `${g.class_id}:${g.period}`;
    groups.set(k, [...(groups.get(k) ?? []), g.group_id as string]);
  }
  const groupsAt = (c: string, p: number) => groups.get(`${c}:${p}`) ?? [];
  const label = dayLabel(date, today, addDays(today, 1), weekdayName(date), formatShort(date));

  // Devices with the same class and groups get the same text: send in batches.
  const batches = new Map<string, { payload: Payload; subs: Sub[] }>();
  for (const d of devices as Row[]) {
    const device = { classId: d.class_id as string, groupIds: list(d.group_ids) };
    const msg = studentAlert(label, cancelled.filter((l) => concerns(l, device, groupsAt)), restored.filter((l) => concerns(l, device, groupsAt)));
    if (!msg) continue;
    const key = msg.title + "\n" + msg.body;
    const b = batches.get(key) ?? { payload: { ...msg, url: `/student?day=${date}` }, subs: [] };
    b.subs.push({ endpoint: d.endpoint as string, p256dh: d.p256dh as string, auth: d.auth as string });
    batches.set(key, b);
  }
  for (const b of batches.values()) await send(b.subs, b.payload);
}

/** Teachers and admins: every new in-app notification also goes to their phone, once. */
export async function alertStaff() {
  const rows = (await sql`update notifications set pushed_at = now()
                          where pushed_at is null and created_at > now() - interval '1 hour'
                          returning teacher_id, title, body`) as Row[];
  if (!rows.length) return;
  const byTeacher = new Map<string, { title: string; body: string }[]>();
  for (const r of rows) byTeacher.set(r.teacher_id as string, [...(byTeacher.get(r.teacher_id as string) ?? []), { title: r.title as string, body: r.body as string }]);
  const subs = (await sql`select p.endpoint, p.p256dh, p.auth, p.teacher_id, coalesce(u.role = 'admin', false) as admin_only
                          from push_subscriptions p left join app_users u on u.teacher_id = p.teacher_id
                          where p.teacher_id = any(${[...byTeacher.keys()]}::text[])`) as Row[];
  for (const s of subs) {
    const msg = staffAlert(byTeacher.get(s.teacher_id as string) ?? []);
    if (msg) await send([{ endpoint: s.endpoint as string, p256dh: s.p256dh as string, auth: s.auth as string }],
      { ...msg, url: s.admin_only ? "/admin" : "/teacher/notifications" });
  }
}

/** A test alert to ONE device (the "send me a test" button). */
export async function alertTest(endpoint: string, url: string) {
  const [s] = (await sql`select endpoint, p256dh, auth from push_subscriptions where endpoint = ${endpoint}`) as Row[];
  if (!s || !pushPublicKey()) return false;
  await send([{ endpoint: s.endpoint as string, p256dh: s.p256dh as string, auth: s.auth as string }],
    { title: "ההתראות עובדות", body: "מעכשיו תקבלו כאן הודעה על כל שינוי שנוגע לכם.", url });
  return true;
}

/** A message for every active admin: in the app's notifications and, if they turned alerts on, on their phone. */
export async function notifyAdmins(title: string, body: string) {
  await sql`insert into notifications (teacher_id, title, body)
            select teacher_id, ${title}, ${body} from app_users where is_admin and status = 'active' and teacher_id is not null`;
  alertAfter(alertStaff);
}
