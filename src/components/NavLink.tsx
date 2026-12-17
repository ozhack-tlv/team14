"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Top navigation item: the current section gets a bold label and a plum underline.
export function NavLink({ href, children, root }: { href: string; children: React.ReactNode; root?: boolean }) {
  const path = usePathname();
  const on = root ? path === href : path === href || path.startsWith(href + "/");
  return (
    <Link href={href} aria-current={on ? "page" : undefined}
      className={`relative flex h-11 shrink-0 items-center whitespace-nowrap px-2.5 text-sm transition-colors hover:text-primary xl:h-full ${on ? "font-bold text-primary" : "font-medium text-muted"}`}>
      {children}
      {on && <span aria-hidden className="absolute inset-x-1.5 -bottom-px h-0.5 rounded-full bg-primary" />}
    </Link>
  );
}
