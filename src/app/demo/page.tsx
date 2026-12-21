"use client";
import Link from "next/link";
import { LogoMark } from "@/components/Brand";
import { useDB } from "./_lib/store";
import { mutate } from "./_lib/store";
import { pendingTotal } from "./_lib/pending";

const entries = [
  { href: "/demo/teacher/absence", title: "1 · מורה", text: "דווחו על היעדרות בלחיצה אחת.", cta: "דיווח היעדרות", icon: "✎" },
  { href: "/demo/admin", title: "2 · הנהלה", text: "המערכת מציעה מחליף. מאשרים בלחיצה.", cta: "ללוח ההנהלה", icon: "✓" },
  { href: "/demo/student", title: "3 · תלמיד", text: "רואים את המערכת המעודכנת וההתראה.", cta: "למערכת שלי", icon: "☰" },
];

export default function DemoHome() {
  const db = useDB();
  const waiting = db ? pendingTotal(db) : 0;
  const go = (href: string) => {
    if (!db) return;
    mutate((d) => {
      if (href === "/demo/admin") d.me.admin = true;
      if (href === "/demo/teacher/absence" && !d.me.teacherId) {
        const t = d.lessons.find((l) => l.isActive && l.classIds.includes("cls_y2") && l.teacherId)?.teacherId;
        if (t) d.me.teacherId = t;
      }
      if (href === "/demo/student" && !d.me.classId) d.me.classId = "cls_y2";
    });
  };
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-8 px-4 py-10 sm:py-14">
      <div className="flex flex-col items-center gap-3 text-center">
        <LogoMark size={60} />
        <h1 dir="ltr" className="font-serif text-5xl font-bold tracking-tight">SchoolFlow</h1>
        <p className="text-xl text-muted">פחות התעסקות. יותר זמן.</p>
        <p className="max-w-md text-muted">נסו בעצמכם: דווחו כמורה, אשרו כהנהלה וראו את העדכון אצל התלמיד. בלי סיסמה.</p>
      </div>
      <ol className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        {entries.map((e) => (
          <li key={e.href}>
            <Link href={e.href} onClick={() => go(e.href)} className="group relative flex h-full items-center gap-4 rounded-2xl border border-line bg-card p-4 shadow-[0_1px_2px_rgb(41_37_45/0.04)] transition hover:-translate-y-0.5 hover:border-primary hover:shadow-[0_12px_28px_-18px_rgb(41_37_45/0.45)] sm:flex-col sm:items-start sm:p-5">
              <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-lg font-bold text-primary-strong">{e.icon}</span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-lg font-bold">{e.title}</span>
                <span className="text-sm text-muted">{e.text}</span>
                <span className="mt-1 font-semibold text-primary underline-offset-4 group-hover:underline">{e.cta} ←</span>
              </span>
              {e.href === "/demo/admin" && waiting > 0 && (
                <span className="absolute -top-2 end-3 rounded-full bg-danger px-2 py-0.5 text-xs font-bold text-white">{waiting} לאישור</span>
              )}
            </Link>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
        <Link href="/demo/teacher" className="font-semibold text-primary underline-offset-4 hover:underline">כניסה כמורה אחר</Link>
        <span aria-hidden className="text-line">·</span>
        <Link href="/" className="rounded-lg border border-line bg-card px-3 py-1.5 font-semibold text-primary transition-colors hover:border-primary">מעבר למערכת האמיתית</Link>
      </div>
      <p className="mx-auto max-w-xl text-center text-xs text-muted">בית ספר לדוגמה. מה שתעשו נשמר רק אצלכם במכשיר, ואפשר להתחיל מחדש עם &quot;איפוס&quot;.</p>
    </main>
  );
}
