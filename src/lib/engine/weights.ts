// Central optimization weights. A product decision, not hard rules:
// hard constraints (validator.ts) can never be traded off against these.
export const WEIGHTS = {
  cancelLesson: 1000, // preventing a cancelled lesson: very high
  window: 150, // a gap inside the class day: high
  change: 20, // any moved lesson: unnecessary changes cost
  substitute: 25,
  substituteOtherSubject: 60, // supervision only, no teaching
  fairness: 15, // per (substitutions of a teacher)^2
  lateEnd: 1, // shorter school day: minor
} as const;
