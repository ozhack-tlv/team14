import type { Metadata } from "next";
import { DemoApp } from "./DemoApp";

// Open to everyone, no login and no database: the whole demo runs in the visitor's browser,
// so the page is static and hundreds of phones can open it at the same time.
export const metadata: Metadata = {
  title: "SchoolFlow – התנסות חיה",
  description: "נסו את SchoolFlow בעצמכם: תלמיד, מורה, הנהלה ומורה מחליף. בלי סיסמה.",
};

export default function DemoPage() {
  return <DemoApp />;
}
