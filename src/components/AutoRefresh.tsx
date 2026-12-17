"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Keeps an open page current without a manual reload: re-fetches the server data every `seconds`
 * while the tab is visible, and right away when the student comes back to the tab.
 */
export function AutoRefresh({ seconds = 60 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    const id = setInterval(refresh, seconds * 1000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", refresh); window.removeEventListener("focus", refresh); };
  }, [router, seconds]);
  return null;
}
