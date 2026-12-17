export type DivisionId = "middle" | "high";

export interface DivisionPolicy {
  allowSubstitution: boolean;
  allowEarlyRelease: boolean;
  allowLateStart: boolean;
  maxPeriod: number;
}

export interface Lesson {
  id: string;
  classIds: string[];
  /** divisions of all its classes (a few shared lessons span both divisions) */
  divisionIds: DivisionId[];
  teacherId: string | null;
  subjectId: string;
  subjectName: string;
  roomId: string | null;
  period: number;
  locked: boolean;
}

export interface EngineInput {
  /** all regular lessons of ONE weekday */
  lessons: Lesson[];
  policies: Record<DivisionId, DivisionPolicy>;
  /** "teacherId:period" for every period a teacher is absent */
  absent: Set<string>;
  /** "teacherId:period" the teacher can never be scheduled in */
  unavailable: Set<string>;
  /** "classId:period": the class is busy outside the app (חמד"ע) */
  externalBusy: Set<string>;
  teacherDivisions: Record<string, DivisionId[]>;
  teacherSubjects: Record<string, string[]>;
  teacherNames: Record<string, string>;
  classNames: Record<string, string>;
  classDivision: Record<string, DivisionId>;
  /** active teachers that may act as substitutes */
  activeTeachers: string[];
  deadlineMs?: number;
}

export type LessonStatus = "regular" | "moved" | "cancelled" | "substitute";

export interface Placed {
  lessonId: string;
  blockId: number;
  classIds: string[];
  divisionIds: DivisionId[];
  subjectId: string;
  subjectName: string;
  roomId: string | null;
  locked: boolean;
  originalPeriod: number;
  originalTeacherId: string | null;
  period: number | null;
  teacherId: string | null;
  status: LessonStatus;
  explanation: string;
}

export interface Violation {
  code: string;
  message: string;
}

export interface EngineResult {
  placed: Placed[];
  unresolved: { lessonId: string; description: string }[];
  violations: Violation[];
  stats: {
    absencesLessons: number;
    cancelled: number;
    moved: number;
    substituted: number;
    windowsAvoided: number;
    computeMs: number;
    method: string;
  };
}
