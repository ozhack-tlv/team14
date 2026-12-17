import { describe, expect, it } from "vitest";
import { addDays, currentOrNextSchoolDay, dayIndex, formatShort, isSchoolDay, nextSchoolDay, schoolYear } from "@/lib/dates";

describe("school dates (Asia/Jerusalem calendar dates)", () => {
  it("Thursday -> next school day is Sunday, not 'tomorrow'", () => {
    expect(dayIndex("2026-12-17")).toBe(4);
    expect(nextSchoolDay("2026-12-17")).toBe("2026-12-20");
  });
  it("Friday and Saturday roll over to Sunday", () => {
    expect(nextSchoolDay("2026-12-18")).toBe("2026-12-20");
    expect(currentOrNextSchoolDay("2026-12-19")).toBe("2026-12-20");
  });
  it("Saturday is never a school day, Friday has a few lessons", () => {
    expect(isSchoolDay("2026-12-19")).toBe(false);
    expect(isSchoolDay("2026-12-18")).toBe(true);
  });
  it("crosses months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(nextSchoolDay("2026-12-31")).toBe("2027-01-03");
  });
  it("school year runs September to August", () => {
    expect(schoolYear("2026-12-17")).toEqual({ from: "2026-09-01", to: "2027-08-31" });
    expect(schoolYear("2027-03-01")).toEqual({ from: "2026-09-01", to: "2027-08-31" });
    expect(schoolYear("2027-09-01").from).toBe("2027-09-01");
  });
  it("short format", () => {
    expect(formatShort("2026-12-20")).toBe("20.12.2026");
  });
});
