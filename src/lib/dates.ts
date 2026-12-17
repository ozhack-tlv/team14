// All school dates are Asia/Jerusalem calendar dates ("YYYY-MM-DD").
const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" });
export const todayIL = () => fmt.format(new Date());

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** 0 = Sunday ... 4 = Thursday; 5,6 = Friday/Saturday (no school) */
export const dayIndex = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
export const isSchoolDay = (date: string) => dayIndex(date) <= 5; // Sunday-Friday have lessons
const isRegularDay = (date: string) => dayIndex(date) <= 4;
export function nextSchoolDay(from = todayIL()) {
  let d = addDays(from, 1);
  while (!isRegularDay(d)) d = addDays(d, 1);
  return d;
}
export function currentOrNextSchoolDay(from = todayIL()) {
  return isRegularDay(from) ? from : nextSchoolDay(from);
}
const he = new Intl.DateTimeFormat("he-IL", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Jerusalem" });
export const formatDate = (date: string) => he.format(new Date(`${date}T12:00:00Z`));

// Israeli school year: 1 September to 31 August.
export function schoolYear(date = todayIL()) {
  const y = Number(date.slice(0, 4));
  const start = Number(date.slice(5, 7)) >= 9 ? y : y - 1;
  return { from: `${start}-09-01`, to: `${start + 1}-08-31` };
}
