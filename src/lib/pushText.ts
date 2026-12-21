// Pure rules for phone alerts (no database, no network), so they can be unit-tested.

export type AlertLesson = {
  lessonId: string;
  /** the period in the regular timetable */
  period: number;
  subject: string;
  classIds: string[];
  groupId: string | null;
  wholeClass: boolean;
  /** where the lesson is now (for a lesson that is back on): null = still cancelled */
  nowPeriod?: number | null;
};

export type StudentDevice = { classId: string; groupIds: string[] };

/**
 * Does this lesson concern a student who follows `device`? Same rule as the student's own day view:
 * with picked groups, a period shows only their groups (and whole-class lessons). If none of the picked
 * groups is taught in that period, everything is shown.
 * `groupsAt(classId, period)` = the group ids taught in that class at that period.
 */
export function concerns(l: AlertLesson, d: StudentDevice, groupsAt: (classId: string, period: number) => string[]): boolean {
  if (!l.classIds.includes(d.classId)) return false;
  if (!d.groupIds.length || !l.groupId || l.wholeClass || d.groupIds.includes(l.groupId)) return true;
  return !groupsAt(d.classId, l.period).some((g) => d.groupIds.includes(g));
}

/** "היום", "מחר" or "ביום שני 21.12". */
export function dayLabel(date: string, today: string, tomorrow: string, weekday: string, short: string) {
  return date === today ? "היום" : date === tomorrow ? "מחר" : `ב${weekday} ${short}`;
}

const byPeriod = (a: AlertLesson, b: AlertLesson) => a.period - b.period;
const backOn = (l: AlertLesson) => (l.nowPeriod != null && l.nowPeriod !== l.period ? `שעה ${l.period}, ${l.subject}: מתקיים בשעה ${l.nowPeriod}` : `שעה ${l.period}, ${l.subject}: מתקיים בכל זאת`);

/** The alert one student device gets. null = nothing for them. */
export function studentAlert(label: string, cancelled: AlertLesson[], restored: AlertLesson[]): { title: string; body: string } | null {
  // parallel groups of the same subject read as one line ("שעה 3: אנגלית"), not the same line twice
  const once = (ls: AlertLesson[]) => [...new Map(ls.map((l) => [`${l.period}:${l.subject}:${l.nowPeriod ?? ""}`, l])).values()].sort(byPeriod);
  const c = once(cancelled), r = once(restored);
  if (!c.length && !r.length) return null;
  if (!r.length)
    return { title: c.length === 1 ? `בוטל שיעור ${label}` : `בוטלו ${c.length} שיעורים ${label}`, body: c.map((l) => `שעה ${l.period}: ${l.subject}`).join("\n") };
  if (!c.length)
    return { title: r.length === 1 ? `שיעור חזר למערכת ${label}` : `${r.length} שיעורים חזרו למערכת ${label}`, body: r.map(backOn).join("\n") };
  return { title: `שינויים במערכת ${label}`, body: [...c.map((l) => `בוטל: שעה ${l.period}, ${l.subject}`), ...r.map(backOn)].join("\n") };
}

/** Several staff notifications at once become one alert. */
export function staffAlert(items: { title: string; body: string }[]): { title: string; body: string } | null {
  if (!items.length) return null;
  if (items.length === 1) return items[0];
  return { title: `${items.length} עדכונים חדשים`, body: items.map((i) => i.title).join("\n") };
}

/** Push services we agree to send to (the server makes a request to this address). */
export function allowedEndpoint(endpoint: string) {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && endpoint.length < 1000 &&
      /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/.test(u.hostname);
  } catch {
    return false;
  }
}
