import type { Metadata } from "next";
import { AccessibilityMenu } from "@/components/AccessibilityMenu";
import "./globals.css";

export const metadata: Metadata = {
  title: "SchoolFlow – שינויי מערכת אוטומטיים",
  description: "פחות התעסקות. יותר זמן. עדכון מערכת השעות בבית הספר, אוטומטית.",
};

// Applies saved accessibility settings before the first paint (no flash). Mirrors AccessibilityMenu.
const A11Y_INIT = `(function(){try{var s=JSON.parse(localStorage.getItem("schoolflow-a11y")||"{}"),e=document.documentElement,t=[90,100,110,120,130],i=s.step;if(typeof i==="number"&&i>=0&&i<5&&t[i]!==100)e.style.fontSize=t[i]+"%";if(s.contrast)e.setAttribute("data-a11y-contrast","high");if(s.grayscale)e.setAttribute("data-a11y-grayscale","true");if(s.links)e.setAttribute("data-a11y-links","true");if(s.readable)e.setAttribute("data-a11y-readable","true");if(s.motion)e.setAttribute("data-a11y-reduce-motion","true");}catch(x){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full flex flex-col">
        <script dangerouslySetInnerHTML={{ __html: A11Y_INIT }} />
        {children}
        <AccessibilityMenu />
      </body>
    </html>
  );
}
