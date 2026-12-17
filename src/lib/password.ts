import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

// scrypt with a random salt per password. Format: scrypt$<salt b64>$<hash b64>
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32, { N: 16384 });
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

// Always does the same amount of work, even when there is no stored hash.
const DUMMY = "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

export function verifyPassword(password: string, stored: string | null): boolean {
  const [scheme, saltB64, hashB64] = (stored ?? DUMMY).split("$");
  if (scheme !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = scryptSync(password, Buffer.from(saltB64, "base64"), expected.length, { N: 16384 });
  return stored !== null && timingSafeEqual(actual, expected);
}

// Temporary passwords the admin hands out: readable, no look-alike characters.
export function tempPassword(length = 9): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyzACDEFGHJKLMNPQRTUVWXYZ2346789";
  const bytes = randomBytes(length);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

// First password handed out by the school: "admin" + the user name without spaces.
// The user must replace it at first login (must_change_password).
export const initialPassword = (username: string) => "admin" + username.replace(/\s+/g, "");
