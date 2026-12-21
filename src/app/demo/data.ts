// The /demo world: one class (י׳2), one day, a handful of teachers. Pure data and rules, no database.
// The substitute ranking is the same rule-based scoring the real admin screen uses (src/lib/schedule/board.ts).

export const BELLS: Record<number, [string, string]> = {
  1: ["08:00", "08:45"], 2: ["08:50", "09:35"], 3: ["09:45", "10:30"], 4: ["10:35", "11:20"],
  5: ["11:40", "12:25"], 6: ["12:30", "13:15"], 7: ["13:20", "14:05"],
};

export type Teacher = { name: string; subjects: string[]; knowsClass: boolean; division: boolean; busy: number[] };
export const TEACHERS: Record<string, Teacher> = {
  dana: { name: "דנה כהן", subjects: ["מתמטיקה"], knowsClass: true, division: true, busy: [] },
  yossi: { name: "יוסי מזרחי", subjects: ["לשון"], knowsClass: true, division: true, busy: [2] },
  rachel: { name: "רחל גרין", subjects: ["אנגלית"], knowsClass: true, division: true, busy: [3] },
  orit: { name: "אורית בן דוד", subjects: ["אנגלית"], knowsClass: false, division: true, busy: [5] },
  avi: { name: "אבי גולן", subjects: ["פיזיקה"], knowsClass: true, division: true, busy: [5, 6] },
  liat: { name: "ליאת עמר", subjects: ["כימיה"], knowsClass: true, division: true, busy: [6, 7] },
  noa: { name: "נועה שפירא", subjects: ["היסטוריה", "ספרות", "לשון"], knowsClass: true, division: true, busy: [4, 7] },
  michal: { name: "מיכל אברהם", subjects: ["ספרות"], knowsClass: true, division: true, busy: [6] },
  alon: { name: "אלון ברק", subjects: ["לשון"], knowsClass: false, division: true, busy: [1, 2, 3] },
  tamar: { name: "תמר רוזן", subjects: ["ספרות"], knowsClass: false, division: true, busy: [5, 6] },
  ido: { name: "עידו לוי", subjects: ["מדעי המחשב"], knowsClass: true, division: true, busy: [1, 7] },
  shahar: { name: "שחר נוי", subjects: ["ביולוגיה"], knowsClass: true, division: true, busy: [2, 5] },
  shira: { name: "שירה כץ", subjects: ["אנגלית"], knowsClass: false, division: true, busy: [4] },
  yael: { name: "יעל דהן", subjects: ["מתמטיקה"], knowsClass: false, division: false, busy: [] },
};

export type Group = "bio" | "phys" | "cs" | "chem";
export const GROUPS: Record<Group, string> = { bio: "ביולוגיה", phys: "פיזיקה", cs: "מדעי המחשב", chem: "כימיה" };
export type Majors = { a: "bio" | "phys"; b: "cs" | "chem" };

export type Lesson = { id: string; period: number; subject: string; teacher: string; room: string; group?: Group };
export const LESSONS: Lesson[] = [
  { id: "l1", period: 1, subject: "מתמטיקה", teacher: "dana", room: "חדר 21" },
  { id: "l2", period: 2, subject: "לשון", teacher: "yossi", room: "חדר 21" },
  { id: "l3", period: 3, subject: "אנגלית", teacher: "rachel", room: "חדר 21" },
  { id: "l4", period: 4, subject: "היסטוריה", teacher: "noa", room: "חדר 21" },
  { id: "l5a", period: 5, subject: "ביולוגיה", teacher: "shahar", room: "מעבדה 2", group: "bio" },
  { id: "l5b", period: 5, subject: "פיזיקה", teacher: "avi", room: "מעבדה 1", group: "phys" },
  { id: "l6", period: 6, subject: "ספרות", teacher: "michal", room: "חדר 21" },
  { id: "l7a", period: 7, subject: "מדעי המחשב", teacher: "ido", room: "מעבדת מחשבים", group: "cs" },
  { id: "l7b", period: 7, subject: "כימיה", teacher: "liat", room: "מעבדה 3", group: "chem" },
];
export const lessonById = (id: string) => LESSONS.find((l) => l.id === id)!;

/** Changes that are already settled when the demo opens. */
export const FIXED = {
  cancelled: { l1: "דנה כהן בהשתלמות. בשעה הראשונה עדיף לבטל: התלמידים פשוט מגיעים מאוחר יותר." } as Record<string, string>,
  substitute: { l3: { sub: "orit", note: "רחל גרין במילואים" } } as Record<string, { sub: string; note: string }>,
  room: { l4: "ספרייה" } as Record<string, string>,
};
/** Absent today before anyone touches the demo (Michal joins when she reports). */
export const ABSENT_FROM_START = ["dana", "yossi", "rachel"];

export const REASONS = { sick: "מחלה", child: "מחלת ילד/ה", reserve: "מילואים", other: "אחר" } as const;
export type Reason = keyof typeof REASONS;

export type CaseStatus = "open" | "assigned" | "confirmed";
export type Case = { lessonId: string; absent: string; reason: Reason; reportedAt: string; status: CaseStatus; sub?: string; declined: string[] };
export type Role = "student" | "teacher" | "admin" | "sub";
/** A simulated phone alert. role = which demo tab it belongs to (none = someone without a tab here). */
export type Push = { id: number; role?: Role; to: string; title: string; body: string; at: string; read: boolean };

export type State = { cases: Case[]; majors: Majors; pushes: Push[]; nextId: number };
export const SEED: State = {
  cases: [{ lessonId: "l2", absent: "yossi", reason: "sick", reportedAt: "06:52", status: "open", declined: [] }],
  majors: { a: "bio", b: "cs" },
  pushes: [],
  nextId: 1,
};

export type Candidate = { id: string; name: string; score: number; available: boolean; good: string[]; bad: string[] };

/** Rule-based ranking: free at that hour, same subject +40, knows the class +25, same division +15, -10 per substitution already today. */
export function rank(state: State, lessonId: string): Candidate[] {
  const lesson = lessonById(lessonId);
  const c = state.cases.find((x) => x.lessonId === lessonId);
  const absent = new Set([...ABSENT_FROM_START, ...state.cases.map((x) => x.absent)]);
  const subsToday = (t: string) =>
    Object.values(FIXED.substitute).filter((s) => s.sub === t).length +
    state.cases.filter((x) => x.sub === t && x.status !== "open" && x.lessonId !== lessonId).length;
  const busyAt = (t: string, p: number) =>
    TEACHERS[t].busy.includes(p) ||
    Object.entries(FIXED.substitute).some(([l, s]) => s.sub === t && lessonById(l).period === p) ||
    state.cases.some((x) => x.sub === t && x.status !== "open" && x.lessonId !== lessonId && lessonById(x.lessonId).period === p);

  return Object.entries(TEACHERS)
    .filter(([id]) => id !== lesson.teacher)
    .map(([id, t]) => {
      const good: string[] = [], bad: string[] = [];
      let score = 0;
      if (absent.has(id)) bad.push("נעדר/ת היום");
      else if (busyAt(id, lesson.period)) bad.push("מלמד/ת בשעה הזו");
      if (!t.division) bad.push("לא משויך/ת לחטיבה");
      if (c?.declined.includes(id)) bad.push("אמר/ה שלא יכול/ה");
      if (!bad.length) good.push("פנוי/ה בשעה הזו");
      if (t.subjects.includes(lesson.subject)) { score += 40; good.push("מלמד/ת את אותו מקצוע"); }
      if (t.knowsClass) { score += 25; good.push("מכיר/ה את הכיתה"); }
      if (t.division) { score += 15; good.push("מאותה חטיבה"); }
      const n = subsToday(id);
      if (n) { score -= 10 * n; bad.push(n === 1 ? "כבר החלפה אחת היום" : `כבר ${n} החלפות היום`); }
      const available = bad.every((b) => b.startsWith("כבר"));
      return { id, name: t.name, score, available, good, bad };
    })
    .sort((x, y) => Number(y.available) - Number(x.available) || y.score - x.score || x.name.localeCompare(y.name, "he"));
}

/** The student's lessons today: their groups only, each with what changed. */
export type StudentRow = { lesson: Lesson; state: "regular" | "cancelled" | "substitute" | "room" | "pending"; teacher: string; room: string; note?: string };
export function studentDay(state: State): StudentRow[] {
  return LESSONS.filter((l) => !l.group || l.group === state.majors.a || l.group === state.majors.b).map((l) => {
    const base = { lesson: l, teacher: TEACHERS[l.teacher].name, room: l.room };
    if (FIXED.cancelled[l.id]) return { ...base, state: "cancelled" as const };
    if (FIXED.substitute[l.id]) return { ...base, state: "substitute" as const, teacher: TEACHERS[FIXED.substitute[l.id].sub].name, note: `במקום ${base.teacher}` };
    if (FIXED.room[l.id]) return { ...base, state: "room" as const, room: FIXED.room[l.id] };
    const c = state.cases.find((x) => x.lessonId === l.id);
    if (c && c.status !== "open" && c.sub) return { ...base, state: "substitute" as const, teacher: TEACHERS[c.sub].name, note: `במקום ${base.teacher}` };
    if (c) return { ...base, state: "pending" as const };
    return { ...base, state: "regular" as const };
  });
}

export const nowHHMM = () => new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
