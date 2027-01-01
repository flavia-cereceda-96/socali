import { expect, test } from "bun:test";

import { blockFrame, firstHour, HOUR_HEIGHT, layoutColumns, planKind, planSpan, splitDay, toMinutes } from "./day-timeline";

const plan = (over: Partial<Parameters<typeof splitDay>[0][number]> & { id: string }) => ({
  date: "2027-01-14",
  endDate: null,
  time: null,
  endTime: null,
  myStatus: "confirmed",
  goingCount: 1,
  ...over,
});

test("a plan is just me until someone else is going, and not answered until I reply", () => {
  expect(planKind({ myStatus: "confirmed", goingCount: 1 })).toBe("solo");
  expect(planKind({ myStatus: "confirmed", goingCount: 2 })).toBe("friends");
  expect(planKind({ myStatus: "pending", goingCount: 4 })).toBe("pending");
  expect(planKind({ myStatus: "declined", goingCount: 4 })).toBe("declined");
});

test("a plan without an end takes one hour, and never runs past midnight", () => {
  expect(planSpan({ time: "13:00", endTime: "14:30" })).toEqual({ start: 780, end: 870 });
  expect(planSpan({ time: "19:00", endTime: null })).toEqual({ start: 1140, end: 1200 });
  expect(planSpan({ time: "23:30", endTime: null })).toEqual({ start: 1410, end: 1440 });
  expect(planSpan({ time: null, endTime: null })).toBeNull();
  expect(toMinutes("24:00")).toBe(1440);
});

test("the day splits into hours, all day and declined; declined plans stay out of the hours", () => {
  const day = splitDay([
    plan({ id: "dinner", time: "20:00", endTime: "22:00", myStatus: "pending", goingCount: 3 }),
    plan({ id: "birthday", goingCount: 5 }),
    plan({ id: "trip", time: "09:00", endDate: "2027-01-16", goingCount: 2 }),
    plan({ id: "gym", time: "07:30", endTime: "08:30" }),
    plan({ id: "skipped", time: "10:00", myStatus: "declined" }),
  ]);
  expect(day.timed.map((item) => [item.plan.id, item.kind])).toEqual([
    ["gym", "solo"],
    ["dinner", "pending"],
  ]);
  expect(day.allDay.map((item) => item.plan.id)).toEqual(["birthday", "trip"]);
  expect(day.declined.map((item) => item.id)).toEqual(["skipped"]);
});

test("the day opens at seven, or earlier when something starts before", () => {
  expect(firstHour([])).toBe(7);
  expect(firstHour([780])).toBe(7);
  expect(firstHour([330, 780])).toBe(5);
});

test("overlapping blocks sit side by side; a block on its own keeps the full width", () => {
  const laid = layoutColumns([
    { id: "climbing", start: 1140, end: 1260 },
    { id: "dinner", start: 1200, end: 1320 },
    { id: "lunch", start: 780, end: 870 },
  ]);
  const by = new Map(laid.map((block) => [block.id, block]));
  expect(by.get("lunch")).toMatchObject({ column: 0, columns: 1 });
  expect(by.get("climbing")).toMatchObject({ column: 0, columns: 2 });
  expect(by.get("dinner")).toMatchObject({ column: 1, columns: 2 });
});

test("a block that starts when another ends takes its place, not a new column", () => {
  const laid = layoutColumns([
    { id: "a", start: 600, end: 660 },
    { id: "b", start: 660, end: 720 },
  ]);
  expect(laid.map((block) => [block.column, block.columns])).toEqual([
    [0, 1],
    [0, 1],
  ]);
});

test("a block is drawn at its hour, and a short one stays tall enough to tap", () => {
  expect(blockFrame(480, 600, 7)).toEqual({ top: HOUR_HEIGHT, height: 2 * HOUR_HEIGHT });
  expect(blockFrame(480, 495, 7).height).toBeGreaterThanOrEqual(44);
});
