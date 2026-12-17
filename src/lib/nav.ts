export const teacherNav = [
  { href: "/teacher", label: "בית" },
  { href: "/teacher/week", label: "המערכת השבועית" },
  { href: "/teacher/absence", label: "דיווח היעדרות" },
  { href: "/teacher/tasks", label: "מבחנים ומטלות" },
  { href: "/teacher/vacation", label: "ימי בחירה" },
  { href: "/teacher/availability", label: "זמינות" },
  { href: "/teacher/notifications", label: "עדכונים" },
];
export const adminNav = [
  { href: "/admin", label: "לוח בקרה" },
  { href: "/admin/schedules", label: "מערכות שעות" },
  { href: "/admin/absences", label: "היעדרויות" },
  { href: "/admin/events", label: "אירועים ומבחנים" },
  { href: "/admin/teachers", label: "מורים" },
  { href: "/admin/reports", label: "דוחות" },
  { href: "/admin/settings", label: "הגדרות" },
];

/** The "my timetable" switch on admin pages, only for admins who also teach. */
export const teacherSwitch = (u: { adminOnly: boolean }) => (u.adminOnly ? undefined : { href: "/teacher", label: "המערכת האישית שלי" });
