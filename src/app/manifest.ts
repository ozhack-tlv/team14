import type { MetadataRoute } from "next";

// Lets the site be added to a phone's home screen (needed on iPhone for alerts).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SchoolFlow – שינויי מערכת",
    short_name: "SchoolFlow",
    description: "מערכת השעות ושינויים בזמן אמת, עם התראות על ביטולים.",
    start_url: "/student",
    display: "standalone",
    background_color: "#f7f4ed",
    theme_color: "#695177",
    lang: "he",
    dir: "rtl",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
