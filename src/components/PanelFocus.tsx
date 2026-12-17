"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Makes a side panel behave like an accessible dialog without trapping the page:
 * focus moves to its heading when it opens (for keyboard and screen-reader users),
 * and Escape closes it, keeping the rest of the URL (class, date, filters).
 */
export function PanelFocus({ closeHref, panelKey, children }: { closeHref: string; panelKey: string; children: React.ReactNode }) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = ref.current?.querySelector<HTMLElement>("h2");
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: window.innerWidth >= 1024 }); }
  }, [panelKey]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) router.push(closeHref, { scroll: false });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeHref, router]);

  return <div ref={ref}>{children}</div>;
}
