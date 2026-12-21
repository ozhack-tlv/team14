import Link from "next/link";
import { LogoMark } from "@/components/Brand";

const entries = [
  { href: "/student", title: "תלמידים", text: "בוחרים כיתה ורואים את המערכת. בלי התחברות.", cta: "למערכת שלי" },
  { href: "/teacher", title: "מורים", text: "מערכת אישית, זמינות ודיווח על היעדרות.", cta: "כניסה למורים" },
  { href: "/admin", title: "הנהלה", text: "מערכות שעות, שיבוץ מחליפים וניהול בית הספר.", cta: "כניסה להנהלה" },
];

export default function Home() {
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
      <div className="flex justify-center">
        <Link href="/demo" className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary-soft px-4 py-2 text-sm font-semibold text-primary-strong transition-colors hover:border-primary">
          <span aria-hidden className="inline-block size-2 rounded-full bg-success" />
          מצב התנסות חי (בלי סיסמה)
        </Link>
      </div>
    </main>
  );
}
