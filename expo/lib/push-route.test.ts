import { describe, expect, test } from "bun:test";

import { pushTarget, routeForPush } from "./push-route";

const id = "11111111-2222-4333-8444-555555555555";

describe("tapping a notification", () => {
  test("opens the plan, person or group it is about", () => {
    expect(routeForPush(`/event/${id}`)).toBe(`/plan/${id}`);
    expect(routeForPush(`/person/${id}`)).toBe(`/person/${id}`);
    expect(routeForPush(`/people/groups/${id}`)).toBe(`/group/${id}`);
    expect(routeForPush("/people")).toBe("/friends");
    expect(routeForPush("/calendar")).toBe("/calendar");
  });

  test("anything else lands on Notifications, never on an address the sender chose", () => {
    expect(routeForPush("/requests")).toBe("/activity");
    expect(routeForPush("/delete-account")).toBe("/activity");
    expect(routeForPush(`/event/${id}/../../settings`)).toBe("/activity");
    expect(routeForPush(undefined)).toBe("/activity");
  });

  test("a notification for another account opens nothing", () => {
    expect(pushTarget({ path: `/event/${id}`, recipientId: "me" }, "me")).toBe(`/plan/${id}`);
    expect(pushTarget({ path: `/event/${id}`, recipientId: "someone-else" }, "me")).toBeNull();
    expect(pushTarget({ path: `/event/${id}` }, "me")).toBeNull();
  });

  test("a message that asks for a vote opens the vote, everything else about a plan opens the plan", () => {
    expect(pushTarget({ path: `/event/${id}`, recipientId: "me", open: "vote" }, "me")).toBe(`/vote/${id}`);
    expect(pushTarget({ path: `/event/${id}`, recipientId: "me", open: "other" }, "me")).toBe(`/plan/${id}`);
    expect(pushTarget({ path: "/calendar", recipientId: "me", open: "vote" }, "me")).toBe("/calendar");
  });
});
