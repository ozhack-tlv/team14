"use client";

import { btnGhostSm } from "@/components/ui";

export function PrintButton({ label = "הדפסה" }: { label?: string }) {
  return <button type="button" onClick={() => window.print()} className={btnGhostSm + " print:hidden"}>{label}</button>;
}
