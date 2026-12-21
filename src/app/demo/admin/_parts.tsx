"use client";
// Small pieces the demo admin pages share: URL params like the real searchParams, forms that act like
// server-action forms (pending state, then a "redirect"), and the admin session.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useFormStatus } from "react-dom";
import { useDemoAdmin } from "@/app/demo/_lib/ui";
import { BELLS, TEACHER_DIVISIONS } from "@/app/demo/_lib/school";
import { readExtra } from "./_actions";

/** The real school's bell times, periods 1–10 (the demo school teaches 1–8; 9–10 exist for extra lessons). */
export const BELL_LIST = [...BELLS, { period: 9, starts: "15:20", ends: "16:00" }, { period: 10, starts: "16:00", ends: "16:40" }];
export const TIMES = new Map(BELL_LIST.map((b) => [b.period, `${b.starts}–${b.ends}`]));

/** Real: requireAdmin(). Also makes teachers created in the demo known to the engine. */
export function useAdmin() {
  const s = useDemoAdmin();
  if (s) Object.assign(TEACHER_DIVISIONS, readExtra(s.db).divisions);
  return s;
}

/** searchParams like the real pages read them: a value given once, else "". */
export function useSP() {
  const sp = useSearchParams();
  const str = (k: string) => { const all = sp.getAll(k); return all.length === 1 ? all[0] : ""; };
  return { str, has: (k: string) => sp.has(k) };
}

/** A form without an action: like the real GET forms, it reloads the page with its fields in the URL. */
export function GetForm({ children, className, role }: { children: React.ReactNode; className?: string; role?: string }) {
  const router = useRouter();
  const path = usePathname();
  return (
    <form role={role} className={className} onSubmit={(e) => {
      e.preventDefault();
      const u = new URLSearchParams();
      for (const [k, v] of new FormData(e.currentTarget).entries()) u.append(k, String(v));
      router.push(`${path}?${u.toString()}`);
    }}>{children}</form>
  );
}

/**
 * Turns a demo action (FormData -> the URL the real server action redirects to) into a form action.
 * It waits one frame first, so the pressed button shows its pending state before the engine runs.
 */
export function useAct() {
  const router = useRouter();
  return (fn: (fd: FormData) => string | void, opts?: { scroll?: boolean }) => async (fd: FormData) => {
    await new Promise((r) => setTimeout(r, 30));
    const url = fn(fd);
    if (url) router.push(url, { scroll: opts?.scroll ?? true });
  };
}

/** A submit button that is disabled (and can say so) while its form's action runs. */
export function Submit({ className, children, pendingText, disabled, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return <button {...rest} className={className} disabled={pending || disabled} aria-busy={pending || undefined}>{pending && pendingText ? pendingText : children}</button>;
}
