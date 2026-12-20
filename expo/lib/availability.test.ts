import { expect, test } from "bun:test";

import { busyByDay, friendDot, MAX_COMPARED } from "./availability";

test("a busy friend marks the day with their own place, and a free day has no mark", () => {
  const byDay = busyByDay(["maya", "theo"], [
    { userId: "maya", days: ["2026-12-26"] },
    { userId: "theo", days: ["2026-12-26", "2026-12-27"] },
  ]);
  expect(byDay.get("2026-12-26")).toEqual([0, 1]);
  expect(byDay.get("2026-12-27")).toEqual([1]);
  expect(byDay.has("2026-12-28")).toBe(false);
});

test("a friend who is no longer compared leaves no dots behind", () => {
  const byDay = busyByDay(["theo"], [
    { userId: "maya", days: ["2026-12-26"] },
    { userId: "theo", days: ["2026-12-27"] },
  ]);
  expect([...byDay.keys()]).toEqual(["2026-12-27"]);
});

test("each compared friend has a different dot colour", () => {
  const dots = Array.from({ length: MAX_COMPARED }, (_, place) => friendDot(place));
  expect(new Set(dots).size).toBe(MAX_COMPARED);
});
