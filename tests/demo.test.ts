// The public /demo runs the real engine on a fictional school in the browser. These tests check that the
// fictional school is sound and that a fresh demo always tells the story the demo screens rely on.
import { afterEach, describe, expect, it, vi } from "vitest";
import { validate } from "../src/lib/engine/validator";
import { currentOrNextSchoolDay, dayIndex, nextSchoolDay, todayIL } from "../src/lib/dates";
import { emptyDB } from "../src/app/demo/_lib/db";
import { applyDayEdit, classDay, loadEngineInput, placedFromRows, publishVersion, rankSubstitutes, computeDraft } from "../src/app/demo/_lib/core";
import { seedDB } from "../src/app/demo/_lib/seed";
import { approveAll, approveSubstitute, canDemoAbsence, nextDemoTeacher, pendingLessons, pendingTotal, reportedAbsences, simulateAbsence } from "../src/app/demo/_lib/pending";
import { nextId, pushDate, type DB } from "../src/app/demo/_lib/db";

/** A teacher who teaches י׳2 that day reports a full-day absence. */
function reportFor(db: DB, date: string) {
  const teacherId = db.lessons.find((l) => l.isActive && l.day === dayIndex(date) && l.classIds.includes("cls_y2") && l.teacherId
    && !db.absences.some((a) => a.date === date && a.status === "active" && a.teacherId === l.teacherId))!.teacherId!;
  const a = { id: 90000 + db.absences.length, teacherId, date, periodFrom: 0, periodTo: 10, reason: "sick" as const, note: null, status: "active" as const, createdAt: new Date().toISOString() };
  db.absences.push(a);
  return a;
}
import { CLASSES, WEEKLY_LESSONS } from "../src/app/demo/_lib/school";

afterEach(() => vi.useRealTimers());
const at = (iso: string) => { vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true }); vi.setSystemTime(new Date(iso)); };

describe("the fictional school", () => {
  it("has a full weekly timetable with no clashes on any day", () => {
    const db = emptyDB();
    for (let day = 0; day <= 5; day++) {
      let date = todayIL();
      while (dayIndex(date) !== day) date = new Date(new Date(`${date}T12:00:00Z`).getTime() + 864e5).toISOString().slice(0, 10);
      const input = loadEngineInput(db, date, []);
      expect(input.lessons.length).toBeGreaterThan(30);
      expect(validate(input, placedFromRows(input, []))).toEqual([]);
    }
  });
  it("gives every class lessons every school day", () => {
    for (const c of CLASSES) for (let day = 0; day <= 5; day++)
      expect(WEEKLY_LESSONS.some((l) => l.day === day && l.classIds.includes(c.id))).toBe(true);
  });
});

// Sunday to Friday, morning, in Israel.
describe.each(["2026-12-20T05:00:00Z", "2026-12-22T05:00:00Z", "2026-12-24T05:00:00Z", "2026-12-25T05:00:00Z", "2026-12-26T09:00:00Z"])("a fresh demo on %s", (now) => {
  it("tells the whole story", () => {
    at(now);
    const db = seedDB();
    const today = todayIL(), T0 = currentOrNextSchoolDay(today), T1 = nextSchoolDay(T0);

    // history for the reports, published the evening before
    expect(db.versions.filter((v) => v.status === "published" && v.date < T0).length).toBeGreaterThan(15);
    // today for י׳2: late start, a substitute and a room change, all published
    const day = classDay(db, "cls_y2", T0, dayIndex(T0));
    expect(day.published).toBe(true);
    const first = day.lessons.filter((l) => !l.groupId).sort((a, b) => a.originalPeriod - b.originalPeriod)[0];
    expect(first.status).toBe("cancelled");
    expect(day.lessons.some((l) => l.status === "substitute")).toBe(true);
    expect(day.lessons.some((l) => l.roomChanged)).toBe(true);
    // a demo teacher has a substitution waiting
    const v0 = db.versions.find((v) => v.date === T0 && v.status === "published")!;
    expect(db.featured.teacherId).toBeTruthy();
    expect(db.daily.some((d) => d.versionId === v0.id && d.teacherId === db.featured.teacherId && d.status === "substitute")).toBe(true);
    // a fresh demo starts clean: nothing waits for the admin, the visitor reports an absence themselves
    expect(db.absences.some((a) => a.date > T0 && a.status === "active")).toBe(false);
    expect(db.versions.some((v) => v.date === T1)).toBe(false);
    expect(db.events.some((e) => e.status === "pending")).toBe(false);
    expect(db.vacations.some((v) => v.status === "pending")).toBe(false);
    expect(pendingTotal(db)).toBe(0);
    // a fresh demo starts quiet
    expect(db.pushes).toEqual([]);
    expect(JSON.stringify(db).length).toBeLessThan(1_500_000);
  });
});

describe("demo logic (ported from the server)", () => {
  it("assigning a substitute notifies that teacher and shows up for the students", () => {
    at("2026-12-22T05:00:00Z");
    const db = seedDB();
    const T0 = currentOrNextSchoolDay(todayIL());
    // a teacher of י׳2 reports sick after publishing
    const open = reportFor(db, T0);
    const lesson = db.lessons.find((l) => l.day === dayIndex(T0) && l.teacherId === open.teacherId && l.classIds.includes("cls_y2"))!;
    const { candidates, blocked } = rankSubstitutes(db, T0, lesson.id);
    expect(blocked).toBeNull();
    const best = candidates.find((c) => c.available)!;
    expect(best).toBeTruthy();
    expect(candidates.filter((c) => !c.available).every((c) => c.bad.length > 0)).toBe(true);

    const r = applyDayEdit(db, T0, { kind: "substitute", lessonId: lesson.id, teacherId: best.teacherId });
    expect(r.ok).toBe(true);
    expect(db.notifications.some((n) => n.teacherId === best.teacherId && n.title.startsWith("שובצת כמחליף/ה"))).toBe(true);
    expect(db.pushes.some((p) => p.teacherId === best.teacherId)).toBe(true);
    const seen = classDay(db, "cls_y2", T0, dayIndex(T0)).lessons.find((l) => l.originalPeriod === lesson.period && !l.groupId)!;
    expect(seen.status).toBe("substitute");
  });

  it("cancelling a lesson in a published day alerts that class's students once", () => {
    at("2026-12-22T05:00:00Z");
    const db = seedDB();
    const T0 = currentOrNextSchoolDay(todayIL());
    const lesson = db.lessons.find((l) => l.day === dayIndex(T0) && l.classIds.includes("cls_t1") && l.period === 4)!;
    expect(applyDayEdit(db, T0, { kind: "cancel", lessonId: lesson.id }).ok).toBe(true);
    const alerts = db.pushes.filter((p) => p.role === "student");
    expect(alerts.map((p) => p.classId)).toEqual(["cls_t1"]);
    expect(alerts[0].title).toContain("בוטל שיעור");
    applyDayEdit(db, T0, { kind: "note", lessonId: lesson.id, note: "x" });
    expect(db.pushes.filter((p) => p.role === "student").length).toBe(1);
    // putting it back tells them it is on again
    expect(applyDayEdit(db, T0, { kind: "restore", lessonId: lesson.id }).ok).toBe(true);
    expect(db.pushes.filter((p) => p.role === "student").at(-1)!.title).toContain("חזר למערכת");
  });

  it("the engine handles tomorrow and the draft can be published", () => {
    at("2026-12-22T05:00:00Z");
    const db = seedDB();
    const T1 = nextSchoolDay(currentOrNextSchoolDay(todayIL()));
    reportFor(db, T1); // absences now arrive when a teacher reports one
    const { versionId, result } = computeDraft(db, T1, { deadlineMs: 300 });
    expect(result.violations).toEqual([]);
    expect(result.placed.some((p) => p.status !== "regular")).toBe(true);
    expect(publishVersion(db, versionId)).toEqual({ ok: true });
    expect(db.versions.find((v) => v.id === versionId)!.status).toBe("published");
    expect(db.notifications.length).toBeGreaterThan(0);
  });
});

describe("simple approval: inline recommendation, one-tap approve, approve all", () => {
  it("a reported absence shows the recommended substitute, and one tap makes it live for the students", () => {
    at("2026-12-22T05:00:00Z");
    const db = seedDB();
    const T0 = currentOrNextSchoolDay(todayIL());
    reportFor(db, T0);
    const pending = pendingLessons(db, T0);
    expect(pending.length).toBeGreaterThan(0);
    expect(pendingTotal(db)).toBe(pending.length);
    const item = pending.find((p) => p.classIds.includes("cls_y2"))!;
    expect(item.recommended).toBeTruthy();
    expect(item.recommended!.pills).toContain("פנוי");

    const r = approveSubstitute(db, T0, item.lessonId);
    expect(r.ok).toBe(true);
    const seen = classDay(db, "cls_y2", T0, dayIndex(T0)).lessons.find((l) => l.originalPeriod === item.period && !l.groupId)!;
    expect(seen.status).toBe("substitute");
    expect(seen.teacher).toBe(item.recommended!.name);
    expect(db.pushes.some((p) => p.role === "student" && p.classId === "cls_y2")).toBe(true);
    expect(db.notifications.some((n) => n.teacherId === item.recommended!.teacherId && n.title.startsWith("שובצת כמחליף/ה"))).toBe(true);
    expect(pendingLessons(db, T0).some((p) => p.lessonId === item.lessonId)).toBe(false);
  });

  it("approving on a day with no version yet publishes only the approved lessons", () => {
    at("2026-12-22T05:00:00Z");
    const db = seedDB();
    const T1 = nextSchoolDay(currentOrNextSchoolDay(todayIL()));
    reportFor(db, T1);
    const pending = pendingLessons(db, T1);
    expect(pending.length).toBeGreaterThan(1);
    const [first, second] = pending;
    expect(approveSubstitute(db, T1, first.lessonId).ok).toBe(true);
    const pub = db.versions.find((v) => v.date === T1 && v.status === "published")!;
    expect(pub).toBeTruthy();
    // the other lesson is still waiting, not cancelled by the engine
    expect(pendingLessons(db, T1).map((p) => p.lessonId)).toContain(second.lessonId);
    const row = db.daily.find((d) => d.versionId === pub.id && d.lessonId === second.lessonId)!;
    expect(row.status).toBe("regular");
  });

  it("approve all approves every pending recommendation, with no substitute double-booked", () => {
    at("2026-12-22T05:00:00Z");
    const db = seedDB();
    const sim = simulateAbsence(db)!;
    expect(sim).toBeTruthy();
    const before = pendingLessons(db, sim.date);
    expect(before.length).toBeGreaterThan(1);
    const r = approveAll(db, sim.date);
    expect(r.approved).toBe(before.length);
    expect(pendingLessons(db, sim.date)).toEqual([]);
    expect(pendingTotal(db)).toBe(0);
    const pub = db.versions.find((v) => v.date === sim.date && v.status === "published")!;
    const subs = db.daily.filter((d) => d.versionId === pub.id && d.status === "substitute");
    const slots = subs.map((d) => `${d.teacherId}:${d.period}`);
    expect(new Set(slots).size).toBe(slots.length);
    expect(db.pushes.some((p) => p.role === "student")).toBe(true);
  });
});

describe("student alerts belong to one day", () => {
  it("an approved substitute alerts students with the day of the change", () => {
    at("2026-12-22T05:00:00Z");
    const db = seedDB();
    const sim = simulateAbsence(db)!;
    approveAll(db, sim.date);
    const alerts = db.pushes.filter((p) => p.role === "student" && p.title.startsWith("שינוי במערכת"));
    expect(alerts.length).toBeGreaterThan(0);
    for (const a of alerts) {
      expect(a.date).toBe(sim.date);
      expect(pushDate(a)).toBe(sim.date);
    }
  });

  it("alerts saved before the date field existed get their day from the link, and undated ones match no day", () => {
    const base = { id: 1, to: "", role: "student" as const, title: "שינוי במערכת", body: "", createdAt: "" };
    expect(pushDate({ ...base, url: "/demo/student?day=2026-12-14" })).toBe("2026-12-14");
    expect(pushDate({ ...base, url: "/demo/student?day=2026-12-14", date: "2026-12-15" })).toBe("2026-12-15");
    expect(pushDate({ ...base, url: "/demo/student" })).toBeNull();
  });
});

describe("a teacher's absence report is visible to the admin", () => {
  const report = (db: DB, teacherId: string, date: string) => {
    for (const a of db.absences) if (a.teacherId === teacherId && a.date === date && a.status === "active") a.status = "cancelled";
    db.absences.push({ id: 95000 + db.absences.length, teacherId, date, periodFrom: 0, periodTo: 10, reason: "sick", note: null, status: "active", createdAt: new Date().toISOString(), reported: true });
  };

  it("a fresh demo lists no reports, the seeded absences are not counted as new reports", () => {
    at("2026-12-22T05:00:00Z");
    expect(reportedAbsences(seedDB())).toEqual([]);
  });

  it("a report on a day with lessons that need a substitute is listed as waiting", () => {
    at("2026-12-22T05:00:00Z");
    const db = seedDB();
    const date = nextSchoolDay(currentOrNextSchoolDay(todayIL()));
    const teacherId = db.lessons.find((l) => l.isActive && l.day === dayIndex(date) && l.teacherId)!.teacherId!;
    report(db, teacherId, date);
    const r = reportedAbsences(db).find((x) => x.teacherId === teacherId && x.date === date)!;
    expect(r).toBeTruthy();
    expect(r.waiting).toBeGreaterThan(0);
    expect(pendingLessons(db, date).some((p) => p.absentId === teacherId)).toBe(true);
  });

  it("a report on a day where the teacher has no lessons is still listed for the admin", () => {
    at("2026-12-22T05:00:00Z");
    const db = seedDB();
    const date = currentOrNextSchoolDay(todayIL());
    const teacherId = db.teachers.find((t) => t.active && !db.lessons.some((l) => l.isActive && l.teacherId === t.id && l.day === dayIndex(date)))!.id;
    report(db, teacherId, date);
    expect(pendingLessons(db, date).some((p) => p.absentId === teacherId)).toBe(false);
    const r = reportedAbsences(db).find((x) => x.teacherId === teacherId && x.date === date)!;
    expect(r).toBeTruthy();
    expect(r.lessons).toBe(0);
    expect(r.waiting).toBe(0);
  });

  it("a report whose lessons were already covered is still listed", () => {
    at("2026-12-22T05:00:00Z");
    const db = seedDB();
    const date = currentOrNextSchoolDay(todayIL());
    // a seeded absence of today whose lessons the published version already covered
    const seeded = db.absences.find((a) => a.date === date && a.status === "active"
      && db.lessons.some((l) => l.isActive && l.teacherId === a.teacherId && l.day === dayIndex(date)))!;
    expect(seeded).toBeTruthy();
    report(db, seeded.teacherId, date);
    const r = reportedAbsences(db).find((x) => x.teacherId === seeded.teacherId && x.date === date)!;
    expect(r).toBeTruthy();
    expect(r.lessons).toBeGreaterThan(0);
  });
});

describe("demo teacher who already reported on a date", () => {
  it("Yossi Mizrahi on Wednesday 23.12 after approval: he can no longer demo that day, another teacher can", () => {
    at("2026-12-22T07:42:00Z");
    const db = seedDB();
    const date = "2026-12-23";
    expect(canDemoAbsence(db, "tch_yossi", date)).toBe(true);
    db.absences.push({ id: nextId(db), teacherId: "tch_yossi", date, periodFrom: 0, periodTo: 10, reason: "sick", note: null, status: "active", createdAt: new Date().toISOString(), reported: true });
    expect(canDemoAbsence(db, "tch_yossi", date)).toBe(false);
    expect(pendingLessons(db, date).filter((p) => p.absentId === "tch_yossi").length).toBe(3);
    approveAll(db, date);
    expect(canDemoAbsence(db, "tch_yossi", date)).toBe(false);
    const other = nextDemoTeacher(db, date, "tch_yossi")!;
    expect(other).toBeTruthy();
    expect(other.id).not.toBe("tch_yossi");
    expect(canDemoAbsence(db, other.id, date)).toBe(true);
    db.absences.push({ id: nextId(db), teacherId: other.id, date, periodFrom: 0, periodTo: 10, reason: "sick", note: null, status: "active", createdAt: new Date().toISOString(), reported: true });
    expect(pendingLessons(db, date).filter((p) => p.absentId === other.id).length).toBeGreaterThan(0);
    // another day is unaffected for Yossi
    expect(canDemoAbsence(db, "tch_yossi", "2026-12-24")).toBe(true);
  });
});
