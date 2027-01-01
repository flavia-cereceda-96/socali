import { describe, expect, test } from "bun:test";

import { inviteRoute, inviteStep, rememberInvite, takePendingInvite } from "./invite-link";

const TOKEN = "e8c4e20a-69e0-4ff0-8470-afc2ed62207a";

describe("invite link opened in the app", () => {
  test("a signed-in person answers right away, without a name", () => {
    expect(inviteStep("none", true)).toBe("answer");
    expect(inviteStep("pending", true)).toBe("answer");
  });

  test("someone who already answered, or the organiser, goes straight to the plan", () => {
    expect(inviteStep("confirmed", true)).toBe("open-plan");
    expect(inviteStep("declined", true)).toBe("open-plan");
    expect(inviteStep("organiser", true)).toBe("open-plan");
  });

  test("someone signed out logs in first", () => {
    expect(inviteStep("none", false)).toBe("log-in");
  });

  test("an answer this build doesn't know still lets the person answer", () => {
    expect(inviteStep("__unknown__", true)).toBe("answer");
  });

  test("only a real link token makes a screen address", () => {
    expect(inviteRoute(TOKEN)).toBe(`/invite/event/${TOKEN}`);
    expect(inviteRoute("../settings")).toBeNull();
    expect(inviteRoute(undefined)).toBeNull();
  });

  test("the invite is handed back once after logging in", () => {
    rememberInvite(TOKEN);
    expect(takePendingInvite()).toBe(`/invite/event/${TOKEN}`);
    expect(takePendingInvite()).toBeNull();
    rememberInvite("nope");
    expect(takePendingInvite()).toBeNull();
  });
});
