import { PushButton } from "./PushButton";
import { pushPublicKey } from "@/lib/push";

const TEXT = {
  student: ["התראה לטלפון ברגע שמתבטל לכם שיעור.", "התראות על ביטולים פועלות בטלפון הזה."],
  teacher: ["התראה לטלפון כשמשבצים אותך למילוי מקום, כשהמערכת שלך משתנה או כשבקשה שלך מטופלת.", "התראות פועלות בטלפון הזה."],
  admin: ["התראה לטלפון כשמורה מדווח/ת על היעדרות, לא יכול/ה למלא מקום או שולח/ת בקשה לאישור.", "התראות פועלות בטלפון הזה."],
} as const;

/** The "turn on phone alerts" strip. Renders nothing until the site has a push key (VAPID_PRIVATE_KEY). */
export function AlertsBar({ kind }: { kind: keyof typeof TEXT }) {
  const key = pushPublicKey();
  if (!key) return null;
  const [off, on] = TEXT[kind];
  return <PushButton publicKey={key} who={kind === "student" ? "student" : "staff"} offText={off} onText={on} />;
}
