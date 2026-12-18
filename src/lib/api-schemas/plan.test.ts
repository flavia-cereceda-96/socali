import { describe, expect, it } from "vitest";

import { toPlan, type EventRow } from "./plan";

const row: EventRow = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Brunch",
  emoji: "🎉",
  date: "2026-12-20",
  end_date: null,
  time: "16:14:00",
  end_time: null,
  location: null,
  date_confirmed: true,
  created_by: "creator",
  creator_rsvp: "confirmed",
};

describe("toPlan", () => {
  it("takes the maker's own answer from the plan and trims the time to HH:MM", () => {
    const plan = toPlan(row, "creator", undefined, []);
    expect(plan.isMine).toBe(true);
    expect(plan.myStatus).toBe("confirmed");
    expect(plan.time).toBe("16:14");
  });

  it("takes a guest's answer from their invitation, pending until they reply", () => {
    expect(toPlan(row, "guest", "declined", []).myStatus).toBe("declined");
    expect(toPlan(row, "guest", undefined, []).myStatus).toBe("pending");
    expect(toPlan(row, "guest", undefined, []).isMine).toBe(false);
  });
});
