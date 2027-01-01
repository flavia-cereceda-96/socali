import { describe, expect, it } from "vitest";

import { toBusyHours, toUnavailable, unavailableProblem, UnavailableInput } from "./unavailable";

describe("unavailable time", () => {
  it("takes a whole day or a pair of hours that end after they start", () => {
    expect(unavailableProblem({})).toBeNull();
    expect(unavailableProblem({ start: "09:00", end: "12:00" })).toBeNull();
    expect(unavailableProblem({ start: "09:00" })).not.toBeNull();
    expect(unavailableProblem({ end: "12:00" })).not.toBeNull();
    expect(unavailableProblem({ start: "12:00", end: "12:00" })).not.toBeNull();
    expect(unavailableProblem({ start: "12:00", end: "09:00" })).not.toBeNull();
  });

  it("refuses a time that is not a time of day and a label over 60 characters", () => {
    expect(UnavailableInput.safeParse({ date: "2027-01-17", start: "25:00", end: "26:00" }).success).toBe(false);
    expect(UnavailableInput.safeParse({ date: "2027-01-17", label: "x".repeat(61) }).success).toBe(false);
    expect(UnavailableInput.safeParse({ date: "2027-01-17", label: "Admin day" }).success).toBe(true);
  });

  it("hands the owner their label, and friends only the hours", () => {
    const row = { id: "b1", day: "2027-01-17", start_time: "09:00:00", end_time: "12:00:00", label: "Admin day" };
    expect(toUnavailable(row)).toMatchObject({ id: "b1", date: "2027-01-17", start: "09:00", end: "12:00", label: "Admin day" });
    expect(toBusyHours(row)).toEqual({ date: "2027-01-17", start: "09:00", end: "12:00" });
    expect(Object.keys(toBusyHours(row))).not.toContain("label");
  });
});
