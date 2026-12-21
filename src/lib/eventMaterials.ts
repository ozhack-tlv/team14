// Study material (חומר למבחן) and practice exercises / links (תרגולים וקישורים) attached to a test or event.
// They are kept inside the existing school_events.details text column (no new DB column / migration):
// the teacher's free note first, then an optional "חומר למבחן:" block and a "תרגולים וקישורים:" block.
// Old rows (plain text) are read as a plain note, so nothing breaks.

export type PracticeItem = { text: string; url: string | null };
export type EventContent = { note: string; material: string; practice: PracticeItem[] };

const MAT = "חומר למבחן:";
const PRAC = "תרגולים וקישורים:";

export function packDetails(note: string, material: string, practice: string): string {
  const parts: string[] = [];
  const n = note.trim(), m = material.trim();
  const p = practice.split(/\r?\n/).map((l) => l.replace(/^\s*[•\-*]\s*/, "").trim()).filter(Boolean);
  if (n) parts.push(n);
  if (m) parts.push(`${MAT}\n${m}`);
  if (p.length) parts.push(`${PRAC}\n${p.map((l) => `• ${l}`).join("\n")}`);
  return parts.join("\n\n");
}

const URL_RE = /(https?:\/\/[^\s,)]+|www\.[^\s,)]+)/i;

function practiceItem(line: string): PracticeItem {
  const t = line.replace(/^\s*[•\-*]\s*/, "").trim();
  const m = t.match(URL_RE);
  if (!m) return { text: t, url: null };
  const url = m[1].startsWith("www.") ? `https://${m[1]}` : m[1];
  const text = t.replace(m[1], "").replace(/[\s|:—–-]+$/, "").replace(/^[\s|:—–-]+/, "").trim();
  return { text: text || m[1], url };
}

export function unpackDetails(details: string | null | undefined): EventContent {
  const raw = (details ?? "").replace(/\r/g, "");
  const lines = raw.split("\n");
  const note: string[] = [], material: string[] = [], practice: string[] = [];
  let cur: "note" | "material" | "practice" = "note";
  for (const line of lines) {
    const t = line.trim();
    if (t === MAT || t.startsWith(MAT)) { cur = "material"; const rest = t.slice(MAT.length).trim(); if (rest) material.push(rest); continue; }
    if (t === PRAC || t.startsWith(PRAC)) { cur = "practice"; const rest = t.slice(PRAC.length).trim(); if (rest) practice.push(rest); continue; }
    (cur === "note" ? note : cur === "material" ? material : practice).push(line);
  }
  return {
    note: note.join("\n").trim(),
    material: material.join("\n").trim(),
    practice: practice.map(practiceItem).filter((p) => p.text),
  };
}

export const hasMaterials = (c: EventContent) => !!c.material || c.practice.length > 0;

/** One-line plain text for lists (teacher / admin), without the section markers. */
const clean = (l: string) => l.replace(/^\s*[•\-*]\s*/, "").replace(/:\s*$/, "").trim();

export function detailsSummary(details: string | null | undefined): string {
  const c = unpackDetails(details);
  return [c.note, c.material && `חומר: ${c.material.split("\n").map(clean).filter(Boolean).join(", ")}`, c.practice.length && `תרגולים: ${c.practice.map((p) => clean(p.text)).join(", ")}`]
    .filter(Boolean).join(" · ");
}
