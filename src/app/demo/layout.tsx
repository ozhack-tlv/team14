import type { Metadata } from "next";
import { Suspense } from "react";
import { DemoBanner, DemoBoot, DemoGuide, DemoToasts } from "./_lib/ui";

// The whole SchoolFlow site, 1:1, on a fictional school. Open to everyone, no login and no database:
// everything runs in the visitor's browser, so the pages are static and any number of phones can use it at once.
export const metadata: Metadata = {
  title: "SchoolFlow – התנסות חיה",
  description: "נסו את SchoolFlow בעצמכם: תלמידים, מורים והנהלה, על בית ספר לדוגמה. בלי סיסמה.",
};

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <DemoBanner />
      <DemoBoot />
      <DemoGuide />
      <Suspense>
        <DemoToasts />
        {children}
      </Suspense>
    </>
  );
}
