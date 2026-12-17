"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Top navigation item: the current section gets a bold label and a plum underline.
export function NavLink({ href, children, root }: { href: string; children: React.ReactNode; root?: boolean }) {
  const path = usePathname();
  const on = root ? path === href : path === href || path.startsWith(href + "/");
  return (
    <Link href={href} aria-current={on ? "page" : undefined}
      className={`relative flex h-11 items-center whitespace-nowrap px-2.5 sm:h-full sm:px-3 text-[15px] transition-colors hover:text-primary ${on ? "font-bold text-primary" : "text-fg/80"}`}>
      {children}
      {on && <span className="absolute inset-x-1 -bottom-px h-[3px] rounded-full bg-primary" />}
    </Link>
  );
}
