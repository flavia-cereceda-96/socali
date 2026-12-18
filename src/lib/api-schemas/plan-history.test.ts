import { describe, expect, it } from "vitest";

import { splitPlanHistory, type PlanDayRow } from "./plan-history";

const plan = (id: string, date: string | null, over: Partial<PlanDayRow> = {}): PlanDayRow => ({
  id,
  date,
  end_date: null,
  created_by: "me",
  creator_rsvp: "confirmed",
  ...over,
});
const ids = (rows: PlanDayRow[]) => rows.map((r) => r.id);

describe("splitPlanHistory", () => {
  const today = "2026-12-18";

  it("counts today and later as coming up and earlier days as past, most recent past first", () => {
    const rows = [plan("a", "2026-12-18"), plan("b", "2027-01-03"), plan("c", "2026-11-26"), plan("d", "2026-12-01")];
    const { upcoming, past } = splitPlanHistory(rows, new Map(), "me", today);
    expect(ids(upcoming)).toEqual(["a", "b"]);
    expect(ids(past)).toEqual(["d", "c"]);
  });

  it("keeps a plan that is still running in coming up", () => {
    const rows = [plan("trip", "2026-12-15", { end_date: "2026-12-20" })];
    expect(ids(splitPlanHistory(rows, new Map(), "me", today).upcoming)).toEqual(["trip"]);
  });

  it("counts a past invitation only when the person went, and a coming one unless they declined", () => {
    const rows = [
      plan("went", "2026-12-01", { created_by: "x" }),
      plan("no-reply", "2026-12-02", { created_by: "x" }),
      plan("invited", "2026-12-25", { created_by: "x" }),
      plan("declined", "2026-12-26", { created_by: "x" }),
      plan("not-mine", "2026-12-27", { created_by: "x" }),
    ];
    const answers = new Map([
      ["went", "confirmed"],
      ["no-reply", "pending"],
      ["invited", "pending"],
      ["declined", "declined"],
    ]);
    const { upcoming, past } = splitPlanHistory(rows, answers, "me", today);
    expect(ids(past)).toEqual(["went"]);
    expect(ids(upcoming)).toEqual(["invited"]);
  });

  it("leaves out plans with no date", () => {
    const { upcoming, past } = splitPlanHistory([plan("tbd", null)], new Map(), "me", today);
    expect(upcoming.length + past.length).toBe(0);
  });
});
