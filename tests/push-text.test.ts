import { describe, expect, it } from "vitest";
import { allowedEndpoint, concerns, dayLabel, staffAlert, studentAlert, type AlertLesson } from "../src/lib/pushText";

const lesson = (o: Partial<AlertLesson>): AlertLesson => ({ lessonId: "l", period: 3, subject: "מתמטיקה", classIds: ["c1"], groupId: null, wholeClass: false, ...o });
const none = () => [] as string[];

describe("who gets a cancellation alert", () => {
  it("only devices that follow the lesson's class", () => {
    expect(concerns(lesson({}), { classId: "c1", groupIds: [] }, none)).toBe(true);
    expect(concerns(lesson({}), { classId: "c2", groupIds: [] }, none)).toBe(false);
  });
  it("with picked groups: their group and whole-class lessons, not another group's", () => {
    const groupsAt = () => ["bio", "phys"];
    const bio = lesson({ groupId: "bio" }), phys = lesson({ groupId: "phys" });
    const device = { classId: "c1", groupIds: ["bio"] };
    expect(concerns(bio, device, groupsAt)).toBe(true);
    expect(concerns(phys, device, groupsAt)).toBe(false);
    expect(concerns(lesson({ groupId: "all", wholeClass: true }), device, groupsAt)).toBe(true);
  });
  it("if none of the picked groups is taught in that period, the student sees (and hears about) it", () => {
    expect(concerns(lesson({ groupId: "art" }), { classId: "c1", groupIds: ["bio"] }, () => ["art"])).toBe(true);
  });
});

describe("alert text", () => {
  it("names the day", () => {
    expect(dayLabel("2026-12-21", "2026-12-21", "2026-12-22", "יום שני", "21.12")).toBe("היום");
    expect(dayLabel("2026-12-22", "2026-12-21", "2026-12-22", "יום שלישי", "22.12")).toBe("מחר");
    expect(dayLabel("2026-12-24", "2026-12-21", "2026-12-22", "יום חמישי", "24.12")).toBe("ביום חמישי 24.12");
  });
  it("one and several cancellations, sorted by period", () => {
    expect(studentAlert("מחר", [lesson({ period: 6 })], [])).toEqual({ title: "בוטל שיעור מחר", body: "שעה 6: מתמטיקה" });
    const two = studentAlert("היום", [lesson({ period: 7, subject: "פיזיקה" }), lesson({ period: 2 })], []);
    expect(two).toEqual({ title: "בוטלו 2 שיעורים היום", body: "שעה 2: מתמטיקה\nשעה 7: פיזיקה" });
  });
  it("parallel groups of one subject are one line", () => {
    expect(studentAlert("היום", [lesson({ lessonId: "a", groupId: "g1" }), lesson({ lessonId: "b", groupId: "g2" })], [])).toEqual({ title: "בוטל שיעור היום", body: "שעה 3: מתמטיקה" });
  });
  it("a cancellation that was undone", () => {
    expect(studentAlert("מחר", [], [lesson({ period: 4, nowPeriod: 4 })])?.body).toBe("שעה 4, מתמטיקה: מתקיים בכל זאת");
    expect(studentAlert("מחר", [], [lesson({ period: 4, nowPeriod: 8 })])?.body).toBe("שעה 4, מתמטיקה: מתקיים בשעה 8");
    expect(studentAlert("מחר", [lesson({ period: 1 })], [lesson({ period: 4 })])?.title).toBe("שינויים במערכת מחר");
  });
  it("nothing to say = no alert", () => {
    expect(studentAlert("מחר", [], [])).toBeNull();
    expect(staffAlert([])).toBeNull();
  });
  it("several staff notifications become one alert", () => {
    expect(staffAlert([{ title: "א", body: "1" }])).toEqual({ title: "א", body: "1" });
    expect(staffAlert([{ title: "א", body: "1" }, { title: "ב", body: "2" }])).toEqual({ title: "2 עדכונים חדשים", body: "א\nב" });
  });
});

describe("push addresses", () => {
  it("only real push services over https", () => {
    expect(allowedEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(allowedEndpoint("https://web.push.apple.com/QH1")).toBe(true);
    expect(allowedEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true);
    expect(allowedEndpoint("http://fcm.googleapis.com/x")).toBe(false);
    expect(allowedEndpoint("https://evil.example.com/fcm.googleapis.com")).toBe(false);
    expect(allowedEndpoint("https://fcm.googleapis.com.evil.com/x")).toBe(false);
    expect(allowedEndpoint("not a url")).toBe(false);
  });
});
