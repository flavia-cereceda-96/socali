import { describe, expect, it } from "vitest";

import { calendarShareState } from "./calendar-share";

describe("sharing calendars between two friends", () => {
  const me = "me";
  it("nothing is shared until someone asks", () => expect(calendarShareState(null, me)).toBe("none"));
  it("a request waits for the friend who was asked", () => {
    expect(calendarShareState({ requester_id: me, recipient_id: "ana", status: "pending" }, me)).toBe("requested");
    expect(calendarShareState({ requester_id: "ana", recipient_id: me, status: "pending" }, me)).toBe("incoming");
  });
  it("once accepted, both people are sharing, whoever asked", () => {
    expect(calendarShareState({ requester_id: me, recipient_id: "ana", status: "accepted" }, me)).toBe("sharing");
    expect(calendarShareState({ requester_id: "ana", recipient_id: me, status: "accepted" }, me)).toBe("sharing");
  });
});
