// The demo's study_groups ⨝ study_group_classes queries of the real student pages.
import { STUDY_GROUPS, STUDY_GROUP_CLASSES } from "@/app/demo/_lib/school";

/** Groups of a class other than the whole class (majors, splits, ability groups). */
export const classGroups = (classId: string) =>
  STUDY_GROUPS.filter((g) => g.kind !== "whole_class" && STUDY_GROUP_CLASSES.some((sc) => sc.groupId === g.id && sc.classId === classId));

export const classHasGroups = (classId: string) => classGroups(classId).length > 0;
