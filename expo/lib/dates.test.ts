import { expect, test } from "bun:test";

import { dayKey, dayLabel, dayTag, parseDay, planDays, splitByMonth } from "./dates";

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

test("a day beyond the coming week is tagged with its month, so two Saturdays are not confused", () => {
  const today = new Date(2026, 11, 18);
  expect(dayTag("2026-12-20", today)).toBe("SUN");
  expect(dayTag("2026-12-26", today)).toBe("DEC");
  expect(dayTag("2027-01-23", today)).toBe("JAN");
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
