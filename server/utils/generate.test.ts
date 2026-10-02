import { describe, expect, it } from "vitest";
import { generateSheet, templateSheet } from "./generate";
import { GeneratedSheet, type Place } from "../../shared/types";

const place: Place = { id: "p", name: "故宮", category: "博物館", lat: 25.1, lng: 121.5, notes: "", createdAt: "" };

describe("generateSheet", () => {
  it("falls back to a valid template without an API key", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const { sheet, source } = await generateSheet({ place, band: "lower", photos: [], feedback: [], previous: [] });
    expect(source).toBe("template");
    expect(GeneratedSheet.safeParse(sheet).success).toBe(true);
    expect(sheet.missions.some((m) => m.kind === "safety")).toBe(true);
  });
  it("template title mentions place", () => {
    expect(templateSheet(place, "upper").title).toContain("故宮");
  });
});
