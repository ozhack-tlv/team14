import { describe, expect, it } from "vitest";
import type { DayLesson } from "@/lib/schedule/run";
import { changeLabel, changeLabels, dayRange, studentDay } from "@/lib/schedule/studentView";

const L = (o: Partial<DayLesson>): DayLesson => ({
  period: 1, originalPeriod: 1, subject: "x", teacher: "t", room: "r", status: "regular", groupId: null, kind: "whole_class", note: null, roomChanged: false, ...o,
});
// period 3: two parallel ability groups; the student is in group A
const groupA = L({ period: 3, originalPeriod: 3, subject: "מתמטיקה א", groupId: "gA", kind: "ability_group" });
const groupB = L({ period: 3, originalPeriod: 3, subject: "מתמטיקה ב", groupId: "gB", kind: "ability_group" });

describe("student day view", () => {
  it("a cancelled lesson stays in its original period and is marked cancelled", () => {
    const day = studentDay([L({ period: null, originalPeriod: 2, status: "cancelled", subject: "אנגלית" })], new Set());
    expect(day).toHaveLength(1);
    expect(day[0].period).toBe(2);
    expect(day[0].items[0].cancelled).toBe(true);
    expect(changeLabel(day[0].items[0], 2)?.text).toBe("בוטל");
  });
  it("cancelling group A does not affect a student in group B", () => {
    const day = studentDay([{ ...groupA, period: null, status: "cancelled" }, groupB], new Set(["gB"]));
    expect(day[0].items.map((i) => [i.subject, i.cancelled])).toEqual([["מתמטיקה ב", false]]);
  });
  it("a student in group A sees THEIR cancellation, not group B's lesson as if it were theirs", () => {
    const day = studentDay([{ ...groupA, period: null, status: "cancelled" }, groupB], new Set(["gA"]));
    expect(day[0].items.map((i) => [i.subject, i.cancelled])).toEqual([["מתמטיקה א", true]]);
  });
  it("without a group choice, all parallel groups show, live first", () => {
    const day = studentDay([{ ...groupA, period: null, status: "cancelled" }, groupB], new Set());
    expect(day[0].items.map((i) => i.cancelled)).toEqual([false, true]);
  });
  it("moved lessons appear in the new period with a label", () => {
    const day = studentDay([L({ period: 5, originalPeriod: 2, status: "moved" })], new Set());
    expect(day[0].period).toBe(5);
    expect(changeLabel(day[0].items[0], 5)?.text).toBe("נדחה משעה 2");
  });
  it("teacher change and room change are labelled", () => {
    expect(changeLabel({ ...L({ status: "substitute" }), cancelled: false }, 1)?.text).toBe("מילוי מקום");
    expect(changeLabel({ ...L({ roomChanged: true }), cancelled: false }, 1)?.text).toBe("שינוי חדר");
  });
  it("substitute + moved + room change shows all three", () => {
    const item = { ...L({ period: 2, originalPeriod: 1, status: "substitute", roomChanged: true }), cancelled: false };
    expect(changeLabels(item, 2).map((l) => l.text)).toEqual(["מילוי מקום", "נדחה משעה 1", "שינוי חדר"]);
  });
  it("start/end summary ignores cancelled lessons", () => {
    const day = studentDay([L({ period: null, originalPeriod: 1, status: "cancelled" }), L({ period: 2, originalPeriod: 2 }), L({ period: 6, originalPeriod: 6 })], new Set());
    expect(dayRange(day)).toEqual({ first: 2, last: 6 });
  });
});
