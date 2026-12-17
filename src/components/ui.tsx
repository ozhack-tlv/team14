import Link from "next/link";
import { Logo } from "./Brand";
import { NavLink } from "./NavLink";
import { logoutAction } from "@/app/auth-actions";

type Nav = { href: string; label: string }[];

export function Shell({
  nav, who, switchTo, children, wide,
}: { nav?: Nav; who?: string; switchTo?: { href: string; label: string }; children: React.ReactNode; wide?: boolean }) {
  const initials = who ? who.replace(/^כיתה\s*/, "").split(/\s+/).map((w) => w[0]).slice(0, 2).join("") : "";
  // An admin who also teaches sees both areas side by side, the current one highlighted.
  const area = switchTo ? (switchTo.href === "/teacher" ? "admin" : "teacher") : null;
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2">דילוג לתוכן</a>
      <header className="sticky top-0 z-20 border-b border-line bg-card/95 backdrop-blur">
        {/* One row only from xl: the admin's seven sections plus the area switch need ~1250px. Below that the sections wrap to a second row. */}
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 px-4 xl:h-14 xl:flex-nowrap">
          <div className="flex h-14 items-center xl:h-auto"><Logo /></div>
          {nav && <nav aria-label="ניווט ראשי" className="order-last -mx-4 flex w-[calc(100%+2rem)] flex-wrap justify-center gap-x-0.5 border-t border-line px-2 xl:order-none xl:mx-0 xl:h-full xl:w-auto xl:flex-1 xl:flex-nowrap xl:justify-start xl:border-0 xl:px-0">
            {nav.map((n) => <NavLink key={n.href} href={n.href} root={n.href === "/admin" || n.href === "/teacher"}>{n.label}</NavLink>)}
          </nav>}
          <div className="ms-auto flex items-center gap-2">
            {area && (
              <nav aria-label="מעבר בין אזורים" className="flex rounded-lg border border-line bg-bg p-0.5 text-sm">
                {[["admin", "/admin", "ניהול"], ["teacher", "/teacher", "המערכת שלי"]].map(([k, href, label]) => (
                  <Link key={k} href={href} aria-current={area === k ? "page" : undefined}
                    className={`whitespace-nowrap rounded-md px-2.5 py-1 font-semibold transition-colors ${area === k ? "bg-card text-primary shadow-[0_0_0_1px_var(--color-line)]" : "text-muted hover:text-fg"}`}>{label}</Link>
                ))}
              </nav>
            )}
            {who && (
              <form action={logoutAction} className="flex items-center gap-2 text-sm">
                {initials.length > 1 && <span aria-hidden className="grid size-8 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary-strong">{initials}</span>}
                <span className={`max-w-36 truncate ${initials.length > 1 ? "hidden sm:inline xl:hidden" : "text-muted"}`}>{who}</span>
                <button className="rounded-md px-2 py-1 text-muted underline-offset-4 hover:text-primary hover:underline">יציאה</button>
              </form>
            )}
          </div>
        </div>
      </header>
      <main id="main" className={`mx-auto w-full flex-1 px-4 pb-10 pt-4 sm:pt-6 ${wide ? "max-w-6xl" : "max-w-4xl"}`}>{children}</main>
      <footer className="px-4 pb-6 text-center text-xs text-muted"><span dir="ltr" className="font-serif font-bold">SchoolFlow</span> · פחות התעסקות. יותר זמן.</footer>
    </div>
  );
}

/** Page title row: title, one line of context, and the page's main actions on the inline-end. */
export function PageHeader({ title, sub, children }: { title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold">{title}</h1>
        {sub && <div className="mt-0.5 text-sm text-muted">{sub}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-line bg-card p-4 ${className}`}>{children}</section>;
}

const tones = {
  neutral: "bg-line/60 text-fg",
  primary: "bg-primary-soft text-primary-strong",
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  dangerSolid: "bg-danger text-white",
  warn: "bg-warn-soft text-warn",
};
export type Tone = keyof typeof tones;
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

export function DivisionBadge({ id }: { id: "middle" | "high" }) {
  return <Badge tone="neutral">{id === "middle" ? "חטיבת ביניים" : "חטיבה עליונה"}</Badge>;
}

/** Lesson / change states. Each one has an icon and a word, so it never depends on colour. */
export const STATES = {
  cancelled: { icon: "✕", text: "מבוטל", tone: "dangerSolid" },
  substitute: { icon: "⇄", text: "מילוי מקום", tone: "warn" },
  room: { icon: "⌂", text: "חדר אחר", tone: "primary" },
  moved: { icon: "↕", text: "שעה אחרת", tone: "primary" },
  draft: { icon: "◌", text: "טרם פורסם", tone: "warn" },
  published: { icon: "✓", text: "פורסם", tone: "success" },
  regular: { icon: "", text: "רגיל", tone: "neutral" },
} as const satisfies Record<string, { icon: string; text: string; tone: Tone }>;
export type StateKey = keyof typeof STATES;
export function StateTag({ state, text }: { state: StateKey; text?: string }) {
  const s = STATES[state];
  return <Badge tone={s.tone}>{s.icon && <span aria-hidden>{s.icon}</span>}{text ?? s.text}</Badge>;
}

export const btn = "inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary min-h-11 px-4 py-2 font-semibold text-white transition hover:bg-primary-strong active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50";
export const btnGhost = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-line-strong/50 bg-card min-h-11 px-3.5 py-2 font-medium transition hover:border-primary hover:text-primary";
export const btnSm = btn + " !min-h-9 !px-3 !py-1 text-sm";
export const btnGhostSm = btnGhost + " !min-h-9 !px-3 !py-1 text-sm";
export const btnDangerSm = btnGhost + " !min-h-9 !px-3 !py-1 text-sm text-danger hover:!border-danger hover:!text-danger";
/** A tappable choice (label wrapping a radio/checkbox). It lights up when chosen; the input itself can be sr-only. */
export const choice = "flex min-h-11 cursor-pointer select-none items-center gap-2 rounded-lg border border-line-strong/40 bg-card px-3 py-2 font-semibold transition-colors hover:border-primary has-checked:border-primary has-checked:bg-primary-soft has-checked:text-primary-strong has-focus-visible:ring-2 has-focus-visible:ring-primary";
export const input ="w-full rounded-lg border border-line-strong/70 bg-card min-h-11 px-3 py-2 placeholder:text-muted/80 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25";

const noticeIcon = { info: "i", success: "✓", warn: "!", danger: "✕" } as const;
const noticeTone = { info: "bg-primary-soft text-primary-strong", success: "bg-success-soft text-success", warn: "bg-warn-soft text-warn", danger: "bg-danger-soft text-danger" } as const;
/** One-line message with an icon. status = polite, alert = errors. */
export function Notice({ tone = "info", children, action, className = "" }: { tone?: keyof typeof noticeTone; children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`enter flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg px-3 py-2.5 text-sm font-medium ${noticeTone[tone]} ${className}`}>
      <span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] border-current text-[11px] font-bold">{noticeIcon[tone]}</span>
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed border-line px-4 py-4 text-center text-sm text-muted">{children}</p>;
}
export function Skeleton() {
  return (
    <div aria-busy="true" aria-label="טוען" className="flex flex-col gap-3">
      <div className="h-8 w-56 animate-pulse rounded-lg bg-line/60" />
      <div className="h-16 animate-pulse rounded-xl bg-line/50" />
      <div className="h-40 animate-pulse rounded-xl bg-line/40" />
    </div>
  );
}

// One big strip of figures, separated by hairlines (instead of a card per number).
export function StatStrip({ items }: { items: [string, number | string][] }) {
  return (
    <dl className="grid grid-cols-2 rounded-xl border border-line bg-card sm:flex">
      {items.map(([label, n], i) => (
        <div key={label} className={`flex-1 px-4 py-3 ${i % 2 ? "border-s border-line" : ""} ${i > 1 ? "border-t border-line sm:border-t-0" : ""} ${i > 0 ? "sm:border-s sm:border-line" : ""}`}>
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="tnum text-2xl font-bold">{n}</dd>
        </div>
      ))}
    </dl>
  );
}
