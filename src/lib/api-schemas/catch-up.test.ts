import { describe, expect, it } from "vitest";

import { catchUps } from "./catch-up";

const today = "2026-12-18";

describe("friends to catch up with", () => {
  it("lists a friend last seen more than 30 days ago, and not one seen within 30 days", () => {
    const seen = new Map([
      ["a", "2026-11-17"], // 31 days ago
      ["b", "2026-11-18"], // 30 days ago
      ["c", "2026-12-10"],
    ]);
    expect(catchUps(["a", "b", "c"], seen, new Set(), today)).toEqual([{ userId: "a", lastSeen: "2026-11-17" }]);
  });

  it("leaves out a friend who already shares a coming plan", () => {
    const seen = new Map([["a", "2026-06-01"]]);
    expect(catchUps(["a", "b"], seen, new Set(["a", "b"]), today)).toEqual([]);
  });

  it("puts the longest gap first and friends with no plan together last", () => {
    const seen = new Map([
      ["a", "2026-09-01"],
      ["c", "2026-03-01"],
    ]);
    expect(catchUps(["a", "b", "c"], seen, new Set(), today).map((f) => f.userId)).toEqual(["c", "a", "b"]);
  });
});
