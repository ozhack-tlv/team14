import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SchoolFlow – שינויי מערכת אוטומטיים",
  description: "פחות התעסקות. יותר זמן. עדכון מערכת השעות בבית הספר, אוטומטית.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
