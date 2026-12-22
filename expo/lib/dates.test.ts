import { expect, test } from "bun:test";

import { monthInSentence } from "./dates";
import { rangeLabel } from "./dates";
import { datedDayLabel, dayKey, dayLabel, dayTag, lastSeenLabel, parseDay, planDays, splitByMonth } from "./dates";

test("a day key round-trips through a local date", () => {
  expect(dayKey(parseDay("2026-12-20"))).toBe("2026-12-20");
});

test("a plan covers every day from its start to its end", () => {
  expect(planDays("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  expect(planDays("2026-12-20", null)).toEqual(["2026-12-20"]);
  expect(planDays(null, null)).toEqual([]);
});

test("today and tomorrow are named", () => {
  const today = new Date(2026, 11, 18);
  expect(dayLabel("2026-12-18", today)).toBe("Today");
  expect(dayLabel("2026-12-19", today)).toBe("Tomorrow");
  expect(dayLabel("2026-12-20", today)).toBe("Sun 20 Dec");
});

test("the next plan card names today and tomorrow together with their date", () => {
  const today = new Date(2026, 11, 20);
  expect(datedDayLabel("2026-12-20", today)).toBe("Today · Sun 20 Dec");
  expect(datedDayLabel("2026-12-21", today)).toBe("Tomorrow · Mon 21 Dec");
  expect(datedDayLabel("2026-12-26", today)).toBe("Sat 26 Dec");
});

test("every plan card is tagged with its weekday, near or far", () => {
  expect(dayTag("2026-12-20")).toBe("SUN");
  expect(dayTag("2026-12-26")).toBe("SAT");
  expect(dayTag("2026-12-27")).toBe("SUN");
  expect(dayTag("2027-01-23")).toBe("SAT");
});

test("the coming-soon title names the current month", () => {
  expect(monthInSentence(new Date(2026, 11, 20))).toBe("December");
});

test("coming up shows this month and one more month, nothing further out", () => {
  const today = new Date(2026, 11, 18);
  const plans = ["2026-12-15", "2026-12-18", "2026-12-31", "2027-01-01", "2027-01-31", "2027-02-01", null].map(
    (date) => ({ date }),
  );
  const split = splitByMonth(plans, today);
  expect(split.thisMonth.map((p) => p.date)).toEqual(["2026-12-15", "2026-12-18", "2026-12-31"]);
  expect(split.nextMonth.map((p) => p.date)).toEqual(["2027-01-01", "2027-01-31"]);
  expect(split.nextMonthName).toBe("January");
});

test("how long since a friend was last seen is said in weeks, then months", () => {
  const today = new Date(2026, 11, 18);
  expect(lastSeenLabel("2026-11-13", today)).toBe("Last seen 5 weeks ago");
  expect(lastSeenLabel("2026-08-18", today)).toBe("Last seen 4 months ago");
  expect(lastSeenLabel("2025-06-01", today)).toBe("Last seen over a year ago");
  expect(lastSeenLabel(null, today)).toBe("No plans together yet");
});

test("a plan over several days reads as a range, a one-day plan as its day", () => {
  const today = new Date(2026, 11, 1);
  expect(rangeLabel("2026-12-28", "2027-01-02", today)).toBe("Mon 28 Dec – Sat 2 Jan");
  expect(rangeLabel("2026-12-28", null, today)).toBe("Mon 28 Dec");
  expect(rangeLabel("2026-12-28", "2026-12-28", today)).toBe("Mon 28 Dec");
});
