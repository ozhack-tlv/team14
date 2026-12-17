import Link from "next/link";
import { Logo } from "./Brand";
import { logoutAction } from "@/app/auth-actions";

type Nav = { href: string; label: string }[];

export function Shell({
  nav, who, switchTo, children, wide,
}: { nav?: Nav; who?: string; switchTo?: { href: string; label: string }; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Logo />
          <nav className="order-last flex w-full gap-1 overflow-x-auto sm:order-none sm:ms-4 sm:w-auto sm:flex-1">
            {nav?.map((n) => (
              <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium text-muted hover:bg-primary-soft hover:text-primary">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-2 sm:ms-0">
            {switchTo && <Link href={switchTo.href} className="rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90">{switchTo.label}</Link>}
            {who && (
              <form action={logoutAction} className="flex items-center gap-2 text-sm">
                <span className="hidden text-muted md:inline">{who}</span>
                <button className="rounded-lg border border-line px-3 py-1.5 hover:bg-bg">יציאה</button>
              </form>
            )}
          </div>
        </div>
      </header>
      <main className={`mx-auto w-full flex-1 px-4 py-6 ${wide ? "max-w-6xl" : "max-w-4xl"}`}>{children}</main>
      <footer className="px-4 py-6 text-center text-sm text-muted">SchoolFlow · פחות התעסקות. יותר זמן.</footer>
    </div>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-card p-5 shadow-sm ${className}`}>{children}</section>;
}

const tones = {
  neutral: "bg-bg text-muted",
  primary: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  warn: "bg-warn-soft text-warn",
};
export function Badge({ tone = "neutral", children }: { tone?: keyof typeof tones; children: React.ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

export function DivisionBadge({ id }: { id: "middle" | "high" }) {
  return <Badge tone={id === "middle" ? "warn" : "primary"}>{id === "middle" ? "חטיבת ביניים" : "חטיבה עליונה"}</Badge>;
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
