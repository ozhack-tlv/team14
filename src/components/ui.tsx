import Link from "next/link";
import { Logo } from "./Brand";
import { NavLink } from "./NavLink";
import { logoutAction } from "@/app/auth-actions";

type Nav = { href: string; label: string }[];

export function Shell({
  nav, who, switchTo, children, wide,
}: { nav?: Nav; who?: string; switchTo?: { href: string; label: string }; children: React.ReactNode; wide?: boolean }) {
  const initials = who ? who.replace(/^כיתה\s*/, "").split(/\s+/).map((w) => w[0]).slice(0, 2).join("") : "";
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-0 px-4 sm:h-[68px] sm:flex-nowrap">
          <div className="flex h-14 items-center sm:h-auto"><Logo /></div>
          {nav && <nav aria-label="ניווט ראשי" className="order-last -mx-4 flex w-[calc(100%+2rem)] flex-wrap justify-center border-t border-line px-2 sm:order-none sm:mx-0 sm:h-full sm:w-auto sm:flex-1 sm:flex-nowrap sm:border-0 sm:px-0">
            {nav?.map((n) => <NavLink key={n.href} href={n.href} root={n.href === "/admin" || n.href === "/teacher"}>{n.label}</NavLink>)}
          </nav>}
          <div className="ms-auto flex items-center gap-3">
            {switchTo && <Link href={switchTo.href} className="rounded-xl bg-primary px-3.5 py-2 text-sm font-semibold text-white transition hover:opacity-90">{switchTo.label}</Link>}
            {who && (
              <form action={logoutAction} className="flex items-center gap-2.5 text-sm">
                {initials.length > 1 && <span aria-hidden className="grid size-9 place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary">{initials}</span>}
                <span className={`max-w-40 truncate ${initials.length > 1 ? "hidden md:inline" : "text-muted"}`}>{who}</span>
                <button className="rounded-lg px-2 py-1.5 text-muted underline-offset-4 hover:text-primary hover:underline">יציאה</button>
              </form>
            )}
          </div>
        </div>
      </header>
      <main className={`mx-auto w-full flex-1 px-4 pb-8 pt-5 sm:pt-6 ${wide ? "max-w-6xl" : "max-w-4xl"}`}>{children}</main>
      <footer className="px-4 py-8 text-center text-sm text-muted"><span dir="ltr" className="font-serif font-bold text-fg/70">SchoolFlow</span> · פחות התעסקות. יותר זמן.</footer>
    </div>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-card p-5 ${className}`}>{children}</section>;
}

const tones = {
  neutral: "bg-line/50 text-muted",
  primary: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  warn: "bg-warn-soft text-warn",
};
export function Badge({ tone = "neutral", children }: { tone?: keyof typeof tones; children: React.ReactNode }) {
  return <span className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

export function DivisionBadge({ id }: { id: "middle" | "high" }) {
  return <Badge tone={id === "middle" ? "warn" : "primary"}><span className="whitespace-nowrap">{id === "middle" ? "חטיבת ביניים" : "חטיבה עליונה"}</span></Badge>;
}

export const btn = "inline-flex items-center justify-center rounded-xl bg-primary min-h-12 px-5 py-2.5 font-semibold text-white transition hover:opacity-90 active:scale-[0.98] disabled:opacity-50";
export const btnGhost = "inline-flex items-center justify-center rounded-xl border border-line bg-card min-h-12 px-4 py-2 font-medium transition hover:bg-bg";
export const input = "w-full rounded-xl border border-line bg-card min-h-12 px-3 py-2.5 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line p-6 text-center text-muted">{children}</p>;
}
export function Skeleton() {
  return <div className="h-24 animate-pulse rounded-2xl bg-line/60" />;
}

// One big strip of figures, separated by hairlines (instead of a card per number).
export function StatStrip({ items }: { items: [string, number | string][] }) {
  return (
    <dl className="grid grid-cols-2 rounded-2xl border border-line bg-card sm:flex">
      {items.map(([label, n], i) => (
        <div key={label} className={`flex-1 p-5 ${i % 2 ? "border-s border-line" : ""} ${i > 1 ? "border-t border-line sm:border-t-0" : ""} ${i > 0 ? "sm:border-s sm:border-line" : ""}`}>
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="mt-1 text-3xl font-bold">{n}</dd>
        </div>
      ))}
    </dl>
  );
}
