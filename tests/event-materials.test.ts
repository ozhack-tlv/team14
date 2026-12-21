import { describe, expect, it } from "vitest";
import { detailsSummary, packDetails, unpackDetails } from "../src/lib/eventMaterials";

describe("study material + practice packed into the existing details text", () => {
  it("round-trips note, material and practice (with links)", () => {
    const packed = packDetails("מחשבון מותר", "נגזרות\n• כללי גזירה", "תרגילים 1–8\nתרגול מקוון | https://example.com/x");
    const c = unpackDetails(packed);
    expect(c.note).toBe("מחשבון מותר");
    expect(c.material).toBe("נגזרות\n• כללי גזירה");
    expect(c.practice).toEqual([{ text: "תרגילים 1–8", url: null }, { text: "תרגול מקוון", url: "https://example.com/x" }]);
    expect(detailsSummary(packed)).toBe("מחשבון מותר · חומר: נגזרות, כללי גזירה · תרגולים: תרגילים 1–8, תרגול מקוון");
  });
  it("reads old plain details as a plain note", () => {
    expect(unpackDetails("פרקים 1–3, מחשבון מותר")).toEqual({ note: "פרקים 1–3, מחשבון מותר", material: "", practice: [] });
    expect(unpackDetails(null).note).toBe("");
  });
  it("does not turn javascript: text into a link", () => {
    const c = unpackDetails(packDetails("", "", "javascript:alert(1)"));
    expect(c.practice[0].url).toBeNull();
  });
});
