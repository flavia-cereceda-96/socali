import { expect, test } from "bun:test";

import { DATE_PALETTES, DATE_PALETTE_NAMES, NEXT_PLAN_PAPERS, datePaletteFor, dayColorSlots, dayPapers } from "./day-colors";

test("plans on the same day share a colour", () => {
  const slots = dayColorSlots(["2026-12-20", "2026-12-26", "2026-12-26"]);
  expect(slots["2026-12-26"]).toBe(1);
  expect(Object.keys(slots)).toHaveLength(2);
});

test("different days get different colours", () => {
  const papers = dayPapers([{ date: "2026-12-20" }, { date: "2026-12-26" }, { date: "2026-12-26" }, { date: "2026-12-27" }]);
  expect(new Set(Object.values(papers)).size).toBe(3);
});

test("a fifth day reuses the first colour, never its neighbour's", () => {
  const slots = dayColorSlots(["a", "b", "c", "d", "e"]);
  expect(slots["e"]).toBe(0);
  expect(slots["e"]).not.toBe(slots["d"]);
});

test("plans without a day take no colour", () => {
  expect(dayColorSlots([null, undefined])).toEqual({});
});

test("the chosen palette colours the dates, and same days still match", () => {
  const plans = [{ date: "2026-12-20" }, { date: "2026-12-26" }, { date: "2026-12-26" }];
  for (const name of DATE_PALETTE_NAMES) {
    const papers = dayPapers(plans, name);
    expect(papers["2026-12-20"]).toBe(DATE_PALETTES[name][0]);
    expect(papers["2026-12-26"]).toBe(DATE_PALETTES[name][1]);
  }
  expect(dayPapers(plans, "blues")["2026-12-20"]).not.toBe(dayPapers(plans, "greys")["2026-12-20"]);
});

test("dates stay classic until a palette is picked", () => {
  expect(datePaletteFor(null)).toBe("classic");
  expect(datePaletteFor("purple")).toBe("classic");
  expect(datePaletteFor("greys")).toBe("greys");
});

test("the next-plan card follows the chosen palette, and stays purple in classic", () => {
  expect(NEXT_PLAN_PAPERS.classic.card).toBe("bg-grape");
  expect(new Set(DATE_PALETTE_NAMES.map((name) => NEXT_PLAN_PAPERS[name].card)).size).toBe(DATE_PALETTE_NAMES.length);
});
