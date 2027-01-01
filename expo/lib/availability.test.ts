import { expect, test } from "bun:test";

import { busyByDay, busyMarks, busyOnDay, friendDot, MAX_COMPARED } from "./availability";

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

const HOURS = [
  { userId: "maya", busy: [{ date: "2027-01-14", start: "09:00", end: "12:00" }] },
  {
    userId: "theo",
    busy: [
      { date: "2027-01-14", start: null, end: null },
      { date: "2027-01-14", start: "19:00", end: "21:00" },
      { date: "2027-01-15", start: "13:00", end: "14:30" },
    ],
  },
];

test("a day a friend is busy all day is marked whole; a day with only some busy hours is not", () => {
  const marks = busyMarks(["maya", "theo"], HOURS);
  expect(marks.get("2027-01-14")).toEqual([
    { place: 0, whole: false },
    { place: 1, whole: true },
  ]);
  expect(marks.get("2027-01-15")).toEqual([{ place: 1, whole: false }]);
  expect(marks.has("2027-01-16")).toBe(false);
});

test("on a day, only the busy hours are listed, and a friend busy all day has none on top", () => {
  expect(busyOnDay(["maya", "theo"], HOURS, "2027-01-14")).toEqual({
    whole: [1],
    hours: [{ place: 0, start: "09:00", end: "12:00" }],
  });
  expect(busyOnDay(["maya", "theo"], HOURS, "2027-01-16")).toEqual({ whole: [], hours: [] });
});
