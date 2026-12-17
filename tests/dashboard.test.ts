import { describe, expect, it } from "vitest";
import { classifyRow, dayCounts, dayState } from "@/lib/schedule/dashboard";

const row = (status: "regular" | "moved" | "cancelled" | "substitute", roomChanged = false) =>
  ({ status, teacher: "מורה", originalPeriod: 2, period: status === "cancelled" ? null : 3, roomChanged });

describe("dashboard counters", () => {
  it("counts a manual substitution as handled and as waiting for publish (the 20.12 bug)", () => {
    const c = dayCounts({ rows: [row("regular"), row("substitute")], affected: 0, declines: 0, versionStatus: "draft" });
    expect(c).toEqual({ open: 0, handled: 1, pending: 1 });
  });
  it("counts room-only changes", () => {
    expect(classifyRow(row("regular", true))?.problem).toBe("שינוי חדר");
    expect(dayCounts({ rows: [row("regular", true)], affected: 0, declines: 0, versionStatus: "draft" }).handled).toBe(1);
  });
  it("a cancellation the admin chose is handled, not open", () => {
    expect(classifyRow({ ...row("cancelled"), explanation: "שינוי ידני על ידי ההנהלה: השיעור בוטל." })).toEqual({ open: false, problem: "בוטל בהחלטת ההנהלה" });
  });
  it("cancelled lessons, unhandled absences and declines are open", () => {
    const c = dayCounts({ rows: [row("cancelled"), row("moved")], affected: 2, declines: 1, versionStatus: "draft" });
    expect(c).toEqual({ open: 4, handled: 1, pending: 2 });
  });
  it("nothing is pending once published", () => {
    expect(dayCounts({ rows: [row("substitute")], affected: 0, declines: 0, versionStatus: "published" }).pending).toBe(0);
  });
  it("state labels", () => {
    expect(dayState({ versionStatus: null, absences: 0, open: 0, violations: 0 }).label).toBe("אין שינויים ליום הזה");
    expect(dayState({ versionStatus: null, absences: 2, open: 3, violations: 0 }).label).toBe("יש היעדרויות שלא טופלו");
    expect(dayState({ versionStatus: "draft", absences: 1, open: 1, violations: 0 }).label).toBe("טיוטה");
    expect(dayState({ versionStatus: "draft", absences: 1, open: 0, violations: 0 }).label).toBe("מוכן לפרסום");
    expect(dayState({ versionStatus: "published", absences: 1, open: 0, violations: 0 }).label).toBe("פורסם");
  });
});
