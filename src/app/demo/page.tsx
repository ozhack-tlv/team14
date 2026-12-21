"use client";
import Link from "next/link";
import { LogoMark } from "@/components/Brand";
import { useDB } from "./_lib/store";
import { teacherName } from "./_lib/core";

// The real home page (src/app/page.tsx), pointing at the demo areas.
const entries = [
  { href: "/demo/student", title: "תלמידים", text: "בוחרים כיתה ורואים את המערכת. בלי התחברות.", cta: "למערכת שלי" },
  { href: "/demo/teacher", title: "מורים", text: "מערכת אישית, זמינות ודיווח על היעדרות.", cta: "כניסה למורים" },
  { href: "/demo/admin", title: "הנהלה", text: "מערכות שעות, שיבוץ מחליפים וניהול בית הספר.", cta: "כניסה להנהלה" },
];

export default function DemoHome() {
  const db = useDB();
  const sub = db?.featured.teacherId ? teacherName(db, db.featured.teacherId) : null;
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-10 px-4 py-14">
      <div className="flex flex-col items-center gap-3 text-center">
        <LogoMark size={64} />
        <h1 dir="ltr" className="font-serif text-5xl font-bold tracking-tight">SchoolFlow</h1>
        <p className="text-xl text-muted">פחות התעסקות. יותר זמן.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {entries.map((e) => (
          <Link key={e.href} href={e.href} className="group flex flex-col gap-2 rounded-xl border border-line bg-card p-5 transition-colors hover:border-primary">
            <h2 className="text-lg font-bold">{e.title}</h2>
            <p className="flex-1 text-sm text-muted">{e.text}</p>
            <span className="font-semibold text-primary underline-offset-4 group-hover:underline">{e.cta}</span>
          </Link>
        ))}
      </div>
      <p className="mx-auto max-w-xl text-center text-sm text-muted">
        זה האתר האמיתי, על בית ספר לדוגמה. אפשר לדווח, לשבץ, לפרסם ולראות הכול מכל הצדדים. מה שתעשו נשמר רק אצלכם במכשיר.
        {sub && <> רוצים לראות מילוי מקום? היכנסו למורים בתור {sub}.</>}
      </p>
    </main>
  );
}
