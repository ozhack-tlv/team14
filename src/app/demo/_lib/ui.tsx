"use client";
// Demo versions of the real app's chrome: the same Shell markup and navigation, pointed at /demo/...
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/Brand";
import { NavLink } from "@/components/NavLink";
import { Skeleton } from "@/components/ui";
import { getDB, mutate, resetDemo, useDB, type DB, type Push } from "./store";
import { USERS } from "./school";
import { guideOnNavigate, pendingTotal, readGuide, setGuide, type Guide } from "./pending";

export const teacherNav = [
  { href: "/demo/teacher", label: "בית" },
  { href: "/demo/teacher/week", label: "המערכת השבועית" },
  { href: "/demo/teacher/absence", label: "דיווח היעדרות" },
  { href: "/demo/teacher/tasks", label: "מבחנים ומטלות" },
  { href: "/demo/teacher/vacation", label: "ימי בחירה" },
  { href: "/demo/teacher/availability", label: "זמינות" },
  { href: "/demo/teacher/notifications", label: "עדכונים" },
];
export const adminNav = [
  { href: "/demo/admin", label: "לוח בקרה" },
  { href: "/demo/admin/schedules", label: "מערכות שעות" },
  { href: "/demo/admin/absences", label: "היעדרויות" },
  { href: "/demo/admin/events", label: "אירועים ומבחנים" },
  { href: "/demo/admin/teachers", label: "מורים" },
  { href: "/demo/admin/reports", label: "דוחות" },
  { href: "/demo/admin/settings", label: "הגדרות" },
];

/** Same shape as the real User (src/lib/auth.ts). */
export type DemoUser = { id: number; teacherId: string; name: string; isAdmin: boolean; adminOnly: boolean; mustChangePassword: boolean };
export function userOf(db: DB, teacherId: string | null): DemoUser | null {
  const u = USERS.find((x) => x.teacherId === teacherId);
  const t = db.teachers.find((x) => x.id === teacherId);
  return u && t ? { id: u.id, teacherId: u.teacherId, name: t.fullName, isAdmin: u.isAdmin, adminOnly: u.role === "admin", mustChangePassword: false } : null;
}

/** Real: requireTeacher(). Not logged in -> the demo login. */
export function useDemoTeacher(): { db: DB; user: DemoUser } | null {
  const db = useDB();
  const router = useRouter();
  const user = db ? userOf(db, db.me.teacherId) : null;
  useEffect(() => { if (db && !user) router.replace("/demo/teacher/login"); }, [db, user, router]);
  return db && user ? { db, user } : null;
}
/** Real: requireAdmin(). */
export function useDemoAdmin(): { db: DB; user: DemoUser } | null {
  const db = useDB();
  const router = useRouter();
  const user = db?.me.admin ? userOf(db, "tch_rina") : null;
  useEffect(() => { if (db && !user) router.replace("/demo/admin/login"); }, [db, user, router]);
  return db && user ? { db, user } : null;
}

/** The real Shell (src/components/ui.tsx), with the demo's navigation and a local "יציאה". */
export function DemoShell({ nav, who, children, wide }: { nav?: { href: string; label: string }[]; who?: string; children: React.ReactNode; wide?: boolean }) {
  const router = useRouter();
  const initials = who ? who.replace(/^כיתה\s*/, "").split(/\s+/).map((w) => w[0]).slice(0, 2).join("") : "";
  const logout = () => { mutate((db) => { db.me.teacherId = null; db.me.admin = false; }); router.push("/demo"); };
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2">דילוג לתוכן</a>
      <header className="sticky top-0 z-20 border-b border-line bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 px-4 xl:h-14 xl:flex-nowrap">
          <div className="flex h-14 items-center xl:h-auto">
            <Link href="/demo" aria-label="SchoolFlow, דף הבית של הדמו" className="flex items-center gap-2 rounded-md">
              <LogoMark />
              <span dir="ltr" className="font-serif text-xl font-bold tracking-tight">SchoolFlow</span>
            </Link>
          </div>
          {nav && <nav aria-label="ניווט ראשי" className="order-last -mx-4 flex w-[calc(100%+2rem)] flex-wrap justify-center gap-x-0.5 border-t border-line px-2 xl:order-none xl:mx-0 xl:h-full xl:w-auto xl:flex-1 xl:flex-nowrap xl:justify-start xl:border-0 xl:px-0">
            {nav.map((n) => <NavLink key={n.href} href={n.href} root={n.href === "/demo/admin" || n.href === "/demo/teacher"}>{n.label}</NavLink>)}
          </nav>}
          <div className="ms-auto flex items-center gap-2">
            {who && (
              <div className="flex items-center gap-2 text-sm">
                {initials.length > 1 && <span aria-hidden className="grid size-8 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary-strong">{initials}</span>}
                <span className={`max-w-36 truncate ${initials.length > 1 ? "hidden sm:inline xl:hidden" : "text-muted"}`}>{who}</span>
                <button type="button" onClick={logout} className="rounded-md px-2 py-1 text-muted underline-offset-4 hover:text-primary hover:underline">יציאה</button>
              </div>
            )}
          </div>
        </div>
      </header>
      <main id="main" className={`mx-auto w-full flex-1 px-4 pb-10 pt-4 sm:pt-6 ${wide ? "max-w-6xl" : "max-w-4xl"}`}>{children}</main>
      <footer className="px-4 pb-6 text-center text-xs text-muted"><span dir="ltr" className="font-serif font-bold">SchoolFlow</span> · פחות התעסקות. יותר זמן.</footer>
    </div>
  );
}

/** Loading state while the demo database opens (also what the server renders). */
export function DemoLoading({ nav, wide }: { nav?: { href: string; label: string }[]; wide?: boolean }) {
  return <DemoShell nav={nav} wide={wide}><Skeleton /></DemoShell>;
}

/** The thin live-demo bar on top of every /demo page. */
export function DemoBanner() {
  const router = useRouter();
  const db = useDB();
  const waiting = db ? pendingTotal(db) : 0;
  return (
    <div className="border-b border-primary/15 bg-primary-soft print:hidden">
      <div className="mx-auto flex max-w-7xl items-center gap-1.5 px-3 py-1.5 sm:gap-2.5 sm:px-4">
        <span aria-hidden className="relative flex size-2.5 shrink-0"><span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-50 motion-reduce:animate-none" /><span className="relative inline-flex size-2.5 rounded-full bg-success" /></span>
        <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-primary-strong sm:text-sm"><span className="hidden sm:inline">מצב התנסות חי — </span><span dir="ltr" className="font-serif">SchoolFlow</span></p>
        <Link href="/demo" className="shrink-0 rounded-md px-1.5 py-1 text-[13px] font-semibold text-primary hover:underline sm:px-2 sm:text-sm">החלפת תפקיד</Link>
        <Link href="/demo/admin" onClick={() => mutate((d) => { d.me.admin = true; })} className="relative inline-flex min-h-9 shrink-0 cursor-pointer items-center rounded-md px-2.5 py-1 text-[13px] font-semibold text-primary transition-colors hover:bg-card hover:underline active:bg-card sm:text-sm" aria-label={waiting ? `הנהלה, ${waiting} שיעורים מחכים לאישור` : "הנהלה"}>
          הנהלה
          {waiting > 0 && <span className="absolute -top-1 -end-1.5 grid min-w-[18px] animate-bounce place-items-center rounded-full bg-danger px-1 text-[10px] font-bold leading-[18px] text-white motion-reduce:animate-none">{waiting}</span>}
        </Link>
        <Link href="/" className="shrink-0 rounded-md border border-primary/30 bg-card px-2 py-1 text-[13px] font-semibold text-primary transition-colors hover:border-primary sm:text-sm">מעבר למערכת האמיתית</Link>
        <button type="button" onClick={() => { resetDemo(); setGuide(null); router.push("/demo"); }} aria-label="איפוס דמו" className="shrink-0 rounded-md px-1.5 py-1 text-[13px] font-semibold text-muted transition-colors hover:text-primary sm:text-sm">איפוס</button>
      </div>
    </div>
  );
}

/** The guided-journey popup state (null when it is not shown). */
export function useGuide(): Guide | null {
  const [guide, setG] = useState<Guide | null>(null);
  useEffect(() => {
    const sync = () => setG(readGuide());
    sync();
    window.addEventListener("demo-guide", sync);
    return () => window.removeEventListener("demo-guide", sync);
  }, []);
  return guide;
}

/** The guided journey: after a report, jump to the admin; after approval, jump to the student. */
export function DemoGuide() {
  const router = useRouter();
  const guide = useGuide();
  const pathname = usePathname();
  // moving to another page closes a popup left from the previous screen
  useEffect(() => { if (pathname) guideOnNavigate(pathname); }, [pathname]);
  if (!guide) return null;
  const reported = guide.kind === "reported";
  const go = () => {
    mutate((d) => {
      if (reported) d.me.admin = true;
      else if (guide.classId) { if (d.me.classId !== guide.classId) d.me.groups = null; d.me.classId = guide.classId; }
    });
    setGuide(null);
    router.push(reported ? `/demo/admin?date=${guide.date}` : `/demo/student?day=${guide.date}`);
  };
  return (
    <div role="status" aria-live="assertive" className="pointer-events-none fixed inset-x-0 bottom-3 z-50 mx-auto flex max-w-lg px-3 print:hidden">
      <div className="enter pointer-events-auto flex w-full flex-col gap-2.5 rounded-2xl border border-primary/20 bg-fg p-3.5 text-white shadow-[0_18px_40px_-14px_rgb(41_37_45/0.6)] sm:flex-row sm:items-center">
        <p className="min-w-0 flex-1 font-bold leading-snug">
          {reported ? "הדיווח נשלח! החליפו למנהלת לאשר" : "השיבוץ אושר! החליפו לתלמיד לראות את המערכת וההתראה"}
          {!reported && <span className="block text-xs font-medium text-white/70">המערכת והתלמידים עודכנו בזמן אמת</span>}
        </p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={go} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl bg-white px-4 font-bold text-primary-strong transition hover:bg-primary-soft sm:flex-none">
            {reported ? "לאישור בהנהלה" : "לצפייה אצל התלמיד"} <span aria-hidden>←</span>
          </button>
          <button type="button" onClick={() => setGuide(null)} aria-label="סגירה" className="grid size-9 shrink-0 place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white">✕</button>
        </div>
      </div>
    </div>
  );
}

/** Simulated phone alerts: every new push in the demo pops up like a phone notification. */
export function DemoToasts() {
  const db = useDB();
  const router = useRouter();
  const seen = useRef<number | null>(null);
  const [toasts, setToasts] = useState<Push[]>([]);
  useEffect(() => {
    if (!db) return;
    const max = db.pushes.reduce((m, p) => Math.max(m, p.id), 0);
    if (seen.current === null) { seen.current = max; return; }
    const fresh = db.pushes.filter((p) => p.id > seen.current!);
    seen.current = Math.max(seen.current, max);
    if (!fresh.length) return;
    // While the guided popup ("הדיווח נשלח!..." / "השיבוץ אושר!...") is on screen, the simulated phone
    // alerts at the top would repeat it, so they are skipped (and not shown later either).
    if (readGuide()) return;
    setToasts((t) => [...t, ...fresh].slice(-2));
    const ids = fresh.map((p) => p.id);
    const timer = setTimeout(() => setToasts((t) => t.filter((x) => !ids.includes(x.id))), 7000);
    return () => clearTimeout(timer);
  }, [db]);
  useEffect(() => {
    const sync = () => { if (readGuide()) setToasts([]); };
    window.addEventListener("demo-guide", sync);
    return () => window.removeEventListener("demo-guide", sync);
  }, []);
  const open = (p: Push) => {
    // see it through that person's eyes
    mutate((d) => {
      if (p.role === "student" && p.classId) { if (d.me.classId !== p.classId) d.me.groups = null; d.me.classId = p.classId; }
      if (p.role === "teacher" && p.teacherId) d.me.teacherId = p.teacherId;
      if (p.role === "admin") d.me.admin = true;
    });
    setToasts((t) => t.filter((x) => x.id !== p.id));
    router.push(p.url);
  };
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-2 z-50 mx-auto flex max-w-md flex-col gap-2 px-3 print:hidden">
      {toasts.map((t) => (
        <div key={t.id} className="enter pointer-events-auto rounded-2xl border border-line bg-card p-3 shadow-[0_12px_32px_-12px_rgb(41_37_45/0.45)]">
          <div className="flex items-center gap-2 text-xs text-muted">
            <span aria-hidden className="grid size-5 place-items-center rounded-md bg-primary"><svg viewBox="0 0 32 32" className="size-3.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round"><path d="M16 3.5 27 9.5v13L16 28.5 5 22.5v-13z" /><path d="M5 9.5 16 15.5 27 9.5M16 15.5v13" /></svg></span>
            <span dir="ltr" className="font-semibold text-fg">SchoolFlow</span>
            <span className="ms-auto">עכשיו</span>
          </div>
          <p className="mt-1 font-bold">{t.title}</p>
          <p className="whitespace-pre-line text-sm">{t.body}</p>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted">
            <span>התראה לטלפון של: {t.to}</span>
            <span className="flex gap-3">
              <button type="button" onClick={() => open(t)} className="font-semibold text-primary hover:underline">לצפייה</button>
              <button type="button" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="hover:text-fg">סגירה</button>
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Make sure the demo database exists as soon as the app opens (seeding takes a moment). */
export function DemoBoot() {
  useEffect(() => { getDB(); }, []);
  return null;
}
