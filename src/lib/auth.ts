import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";

const COOKIE = "sf_session";
const SESSION_DAYS = 14;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

// adminOnly: a school manager account (app_users.role = 'admin') that does not teach. Its teachers row is
// inactive, so it never appears in teacher lists or as a substitute; it can only use the admin area.
export type User = { id: number; teacherId: string; name: string; isAdmin: boolean; adminOnly: boolean; mustChangePassword: boolean };

/** The logged-in user (from the DB-backed session cookie), or null. */
export const getUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [r] = await sql`
    select u.id, u.teacher_id, u.is_admin, u.role, u.must_change_password, t.full_name
    from sessions s join app_users u on u.id = s.user_id join teachers t on t.id = u.teacher_id
    where s.token_hash = ${sha(token)} and s.expires_at > now() and u.status <> 'disabled' and (t.active or u.role = 'admin')`;
  return r
    ? { id: r.id as number, teacherId: r.teacher_id as string, name: r.full_name as string, isAdmin: r.is_admin as boolean, adminOnly: r.role === "admin", mustChangePassword: r.must_change_password as boolean }
    : null;
});

/** Teacher area: requires login. A user with a temporary password must set a new one first. */
export async function requireTeacher(opts: { allowPasswordChange?: boolean } = {}): Promise<User> {
  const user = await getUser();
  if (!user) redirect("/teacher/login");
  if (user.mustChangePassword && !opts.allowPasswordChange) redirect("/teacher/password");
  if (user.adminOnly && !opts.allowPasswordChange) redirect("/admin/reports");
  return user;
}

/** Admin area: server-side check on every page and every action. */
export async function requireAdmin(): Promise<User> {
  const user = await getUser();
  if (!user) redirect("/admin/login");
  if (!user.isAdmin) redirect("/teacher?denied=1");
  if (user.mustChangePassword) redirect("/teacher/password");
  return user;
}

export async function startSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  await sql`insert into sessions (token_hash, user_id, expires_at)
            values (${sha(token)}, ${userId}, now() + ${SESSION_DAYS + " days"}::interval)`;
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production", maxAge: SESSION_DAYS * 86400,
  });
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await sql`delete from sessions where token_hash = ${sha(token)}`;
  store.delete(COOKIE);
}

/** Returns an error message (Hebrew) or null when the login succeeded. */
export async function login(username: string, password: string): Promise<string | null> {
  // Normalize what people actually type: invisible direction marks, double spaces, NFC.
  const name = username.normalize("NFC").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim().slice(0, 100);
  if (!name || !password) return "יש להזין שם משתמש וסיסמה.";
  const [{ n }] = (await sql`select count(*)::int as n from login_attempts where username = ${name} and at > now() - interval '10 minutes'`) as { n: number }[];
  if (n >= 5) return "יותר מדי ניסיונות כושלים. נסו שוב בעוד כמה דקות, או פנו למנהלת.";
  // Exact name first; otherwise accept the same words in another order ("אפיק פרידברג" = "פרידברג אפיק"),
  // but only when exactly one account matches.
  let [u] = await sql`select u.id, u.password_hash, u.status from app_users u join teachers t on t.id = u.teacher_id
                      where u.username = ${name} and (t.active or u.role = 'admin')`;
  if (!u) {
    const words = name.split(" ").sort();
    const found = await sql`select u.id, u.password_hash, u.status from app_users u join teachers t on t.id = u.teacher_id
      where (t.active or u.role = 'admin') and array(select w from unnest(string_to_array(u.username, ' ')) w order by w collate "C") = ${words}::text[] limit 2`;
    if (found.length === 1) u = found[0];
  }
  // always run the hash comparison so timing doesn't reveal whether the user exists
  const ok = verifyPassword(password, (u?.password_hash as string | null) ?? null) && u && u.status !== "disabled";
  if (!ok) {
    await sql`insert into login_attempts (username) values (${name})`;
    return "שם משתמש או סיסמה שגויים. אם אין לכם סיסמה עדיין, פנו למנהלת.";
  }
  await sql`delete from login_attempts where username = ${name}`;
  await startSession(u!.id as number);
  return null;
}

export async function setPassword(userId: number, password: string) {
  await sql`update app_users set password_hash = ${hashPassword(password)}, must_change_password = false, status = 'active' where id = ${userId}`;
}

/** Admin resets/creates a temporary password; the user must change it at first login. */
export async function setTemporaryPassword(userId: number, password: string) {
  await sql`update app_users set password_hash = ${hashPassword(password)}, must_change_password = true, status = 'pending_activation' where id = ${userId}`;
  await sql`delete from sessions where user_id = ${userId}`;
}
