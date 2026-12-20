import { expect, test } from "bun:test";

import { dayColorSlots, dayPapers } from "./day-colors";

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
