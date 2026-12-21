// A fictional school for /demo, shaped exactly like the real database tables.
// 8 classes, 23 teachers, a full weekly timetable without clashes, majors shared by two classes.
import type { DivisionId } from "@/lib/engine/types";

export type Grade = { id: string; name: string; divisionId: DivisionId };
export type Klass = { id: string; name: string; gradeId: string };
export type Subject = { id: string; name: string };
export type Room = { id: string; name: string };
export type Teacher = { id: string; fullName: string; active: boolean; sickDaysAllowed: number };
export type StudyGroup = { id: string; name: string; subjectId: string; teacherId: string; kind: string };
export type WeeklyLesson = {
  id: string; day: number; period: number; subjectId: string; teacherId: string | null; roomId: string | null;
  groupId: string | null; locked: boolean; isActive: boolean; classIds: string[];
};
export type Bell = { period: number; starts: string; ends: string };
export type User = { id: number; teacherId: string; username: string; role: "admin" | "teacher"; isAdmin: boolean };

// The real school's bell times.
export const BELLS: Bell[] = [
  { period: 1, starts: "08:15", ends: "09:10" }, { period: 2, starts: "09:10", ends: "09:50" },
  { period: 3, starts: "10:20", ends: "11:05" }, { period: 4, starts: "11:05", ends: "11:50" },
  { period: 5, starts: "12:10", ends: "12:50" }, { period: 6, starts: "12:50", ends: "13:30" },
  { period: 7, starts: "13:50", ends: "14:30" }, { period: 8, starts: "14:30", ends: "15:10" },
];

export const GRADES: Grade[] = [
  { id: "grade_7", name: "ז", divisionId: "middle" }, { id: "grade_8", name: "ח", divisionId: "middle" },
  { id: "grade_9", name: "ט", divisionId: "middle" }, { id: "grade_10", name: "י", divisionId: "high" },
  { id: "grade_11", name: "יא", divisionId: "high" }, { id: "grade_12", name: "יב", divisionId: "high" },
];

const MIDDLE_CLASSES: Klass[] = [
  { id: "cls_z1", name: "ז׳1", gradeId: "grade_7" }, { id: "cls_h1", name: "ח׳1", gradeId: "grade_8" },
  { id: "cls_t1", name: "ט׳1", gradeId: "grade_9" }, { id: "cls_t2", name: "ט׳2", gradeId: "grade_9" },
];
const HIGH_CLASSES: Klass[] = [
  { id: "cls_y1", name: "י׳1", gradeId: "grade_10" }, { id: "cls_y2", name: "י׳2", gradeId: "grade_10" },
  { id: "cls_ya1", name: "י״א1", gradeId: "grade_11" }, { id: "cls_yb1", name: "י״ב1", gradeId: "grade_12" },
];
export const CLASSES: Klass[] = [...MIDDLE_CLASSES, ...HIGH_CLASSES];

const S = (id: string, name: string): Subject => ({ id: `subj_${id}`, name });
export const SUBJECTS: Subject[] = [
  S("math", "מתמטיקה"), S("eng", "אנגלית"), S("lashon", "לשון"), S("hist", "היסטוריה"), S("sci", "מדעים"),
  S("tanach", "תנ״ך"), S("pe", "חינוך גופני"), S("lit", "ספרות"), S("geo", "גיאוגרפיה"), S("civ", "אזרחות"),
  S("bio", "ביולוגיה"), S("phys", "פיזיקה"), S("cs", "מדעי המחשב"), S("chem", "כימיה"),
];

const R = (id: string, name: string): Room => ({ id: `room_${id}`, name });
export const ROOMS: Room[] = [
  R("11", "חדר 11"), R("12", "חדר 12"), R("13", "חדר 13"), R("14", "חדר 14"),
  R("21", "חדר 21"), R("22", "חדר 22"), R("23", "חדר 23"), R("24", "חדר 24"),
  R("31", "חדר 31"), R("32", "חדר 32"), R("lib", "ספרייה"), R("gym", "אולם ספורט"),
  R("lab1", "מעבדה 1"), R("lab2", "מעבדה 2"), R("lab3", "מעבדה 3"), R("comp", "מעבדת מחשבים"),
];
const HOME: Record<string, string> = {
  cls_z1: "room_11", cls_h1: "room_12", cls_t1: "room_13", cls_t2: "room_14",
  cls_y1: "room_21", cls_y2: "room_22", cls_ya1: "room_23", cls_yb1: "room_24",
};

const T = (id: string, fullName: string): Teacher => ({ id: `tch_${id}`, fullName, active: true, sickDaysAllowed: 18 });
// One teacher per subject per division, so the timetable below never double-books anyone.
const MIDDLE_TEACHERS: [Teacher, string][] = [
  [T("orna", "אורנה לוי"), "math"], [T("shira", "שירה כץ"), "eng"], [T("alon", "אלון ברק"), "lashon"],
  [T("amit", "עמית רז"), "hist"], [T("hila", "הילה פרץ"), "sci"], [T("moshe", "משה אזולאי"), "tanach"],
  [T("gil", "גיל שמש"), "pe"], [T("tamar", "תמר רוזן"), "lit"], [T("ronit", "רונית דגן"), "geo"],
];
const HIGH_TEACHERS: [Teacher, string][] = [
  [T("dana", "דנה כהן"), "math"], [T("rachel", "רחל גרין"), "eng"], [T("yossi", "יוסי מזרחי"), "lashon"],
  [T("noa", "נועה שפירא"), "hist"], [T("michal", "יונתן הראל"), "lit"], [T("avner", "אבנר טל"), "tanach"],
  [T("sigal", "סיגל נחום"), "civ"], [T("or", "אור בן חיים"), "pe"],
];
const MAJOR_TEACHERS: [Teacher, string][] = [
  [T("shahar", "שחר נוי"), "bio"], [T("avi", "אבי גולן"), "phys"], [T("ido", "עידו לוי"), "cs"], [T("liat", "ליאת עמר"), "chem"],
];
// Teachers with a light timetable who often substitute, in both divisions.
const EXTRA_TEACHERS: [Teacher, string[]][] = [
  [T("orit", "אורית בן דוד"), ["eng", "lit"]], [T("yael", "יעל דהן"), ["math", "sci"]],
];
// The principal: an admin-only account (like the real school), not a teacher in the lists.
export const PRINCIPAL: Teacher = { id: "tch_rina", fullName: "רינה הדר", active: false, sickDaysAllowed: 0 };

export const TEACHERS: Teacher[] = [
  ...MIDDLE_TEACHERS.map(([t]) => t), ...HIGH_TEACHERS.map(([t]) => t), ...MAJOR_TEACHERS.map(([t]) => t),
  ...EXTRA_TEACHERS.map(([t]) => t), PRINCIPAL,
];
export const TEACHER_SUBJECTS: Record<string, string[]> = Object.fromEntries([
  ...[...MIDDLE_TEACHERS, ...HIGH_TEACHERS, ...MAJOR_TEACHERS].map(([t, s]) => [t.id, [`subj_${s}`]]),
  ...EXTRA_TEACHERS.map(([t, s]) => [t.id, s.map((x) => `subj_${x}`)]),
  // a few teachers teach a second subject
  ["tch_noa", ["subj_hist", "subj_lit", "subj_lashon"]], ["tch_michal", ["subj_lit", "subj_lashon"]], ["tch_hila", ["subj_sci", "subj_bio"]],
]);
export const TEACHER_DIVISIONS: Record<string, DivisionId[]> = Object.fromEntries([
  ...MIDDLE_TEACHERS.map(([t]) => [t.id, ["middle"]]),
  ...[...HIGH_TEACHERS, ...MAJOR_TEACHERS].map(([t]) => [t.id, ["high"]]),
  ...EXTRA_TEACHERS.map(([t]) => [t.id, ["middle", "high"]]),
]);

export const STUDY_GROUPS: StudyGroup[] = [
  { id: "grp_bio", name: "ביולוגיה (מגמה), שחר נוי", subjectId: "subj_bio", teacherId: "tch_shahar", kind: "major" },
  { id: "grp_phys", name: "פיזיקה (מגמה), אבי גולן", subjectId: "subj_phys", teacherId: "tch_avi", kind: "major" },
  { id: "grp_cs", name: "מדעי המחשב (מגמה), עידו לוי", subjectId: "subj_cs", teacherId: "tch_ido", kind: "major" },
  { id: "grp_chem", name: "כימיה (מגמה), ליאת עמר", subjectId: "subj_chem", teacherId: "tch_liat", kind: "major" },
];
export const STUDY_GROUP_CLASSES: { groupId: string; classId: string }[] =
  STUDY_GROUPS.flatMap((g) => ["cls_y1", "cls_y2"].map((classId) => ({ groupId: g.id, classId })));

/** Majors of י׳1 + י׳2 together: [day, period, groups taught in parallel]. */
const MAJOR_SLOTS: [number, number, string[]][] = [
  [1, 5, ["bio", "phys"]], [1, 6, ["bio", "phys"]], [3, 3, ["cs", "chem"]], [3, 4, ["cs", "chem"]],
];
const MAJOR_ROOM: Record<string, string> = { bio: "room_lab2", phys: "room_lab1", cs: "room_comp", chem: "room_lab3" };

function buildTimetable(): WeeklyLesson[] {
  const out: WeeklyLesson[] = [];
  const add = (classes: Klass[], teachers: [Teacher, string][]) => {
    const n = teachers.length;
    classes.forEach((c, ci) => {
      for (let day = 0; day <= 5; day++) {
        const last = day === 5 ? 5 : 7;
        for (let period = 1; period <= last; period++) {
          if ((c.id === "cls_y1" || c.id === "cls_y2") && MAJOR_SLOTS.some(([d, p]) => d === day && p === period)) continue;
          // a Latin square: at any (day, period) the classes of a division learn different subjects
          const [teacher, subj] = teachers[(period - 1 + 2 * day + 2 * ci) % n];
          out.push({
            id: `les_${c.id.slice(4)}_${day}_${period}`, day, period, subjectId: `subj_${subj}`, teacherId: teacher.id,
            roomId: subj === "pe" ? "room_gym" : HOME[c.id], groupId: null, locked: false, isActive: true, classIds: [c.id],
          });
        }
      }
    });
  };
  add(MIDDLE_CLASSES, MIDDLE_TEACHERS);
  add(HIGH_CLASSES, HIGH_TEACHERS);
  for (const [day, period, groups] of MAJOR_SLOTS)
    for (const g of groups) {
      const sg = STUDY_GROUPS.find((x) => x.id === `grp_${g}`)!;
      out.push({
        id: `les_m${g}_${day}_${period}`, day, period, subjectId: sg.subjectId, teacherId: sg.teacherId, roomId: MAJOR_ROOM[g],
        groupId: sg.id, locked: false, isActive: true, classIds: ["cls_y1", "cls_y2"],
      });
    }
  return out;
}
export const WEEKLY_LESSONS: WeeklyLesson[] = buildTimetable();

export const USERS: User[] = [
  ...TEACHERS.filter((t) => t.active).map((t, i) => ({ id: i + 1, teacherId: t.id, username: t.fullName.split(" ").reverse().join(" "), role: "teacher" as const, isAdmin: false })),
  { id: 100, teacherId: PRINCIPAL.id, username: "הדר רינה", role: "admin", isAdmin: true },
];

/** Suggested personas on the demo login screens. */
export const DEMO_TEACHERS = ["tch_michal", "tch_noa", "tch_dana", "tch_orna"];
