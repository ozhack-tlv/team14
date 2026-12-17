// node scripts/set-initial-passwords.mjs
// Gives every teacher WITHOUT a password the initial password "admin" + their name (spaces removed).
// They are forced to choose a new password at first login. Never touches users who already have a
// password, and never touches admin accounts (their temporary password is generated separately).
import { randomBytes, scryptSync } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { requireDatabaseUrl } from "./env.mjs";

const sql = neon(requireDatabaseUrl());
const hash = (pw) => {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64")}$${scryptSync(pw, salt, 32, { N: 16384 }).toString("base64")}`;
};

const users = await sql.query(
  `select id, username from app_users where password_hash is null and not is_admin and role = 'teacher' and status = 'pending_activation'`,
);
const ids = users.map((u) => u.id);
const hashes = users.map((u) => hash("admin" + String(u.username).replace(/\s+/g, "")));
if (ids.length) {
  await sql.query(
    `update app_users u set password_hash = v.h, must_change_password = true
     from unnest($1::int[], $2::text[]) as v(id, h) where u.id = v.id`,
    [ids, hashes],
  );
}
console.log(`✅ הוגדרה סיסמה ראשונית ל-${ids.length} מורים (חובה להחליף בכניסה הראשונה).`);
