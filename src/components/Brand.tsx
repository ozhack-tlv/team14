import Link from "next/link";

// SchoolFlow brand: an outlined cube with a serif wordmark.
export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden stroke="#302c34" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M16 3.5 27 9.5v13L16 28.5 5 22.5v-13z" />
      <path d="M5 9.5 16 15.5 27 9.5M16 15.5v13" />
    </svg>
  );
}

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} aria-label="SchoolFlow, דף הבית" className="flex items-center gap-2 rounded-md">
      <LogoMark />
      <span dir="ltr" className="font-serif text-xl font-bold tracking-tight">SchoolFlow</span>
    </Link>
  );
}
