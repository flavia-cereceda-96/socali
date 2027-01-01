import { describe, expect, it } from "vitest";

import { inviteAnswerOf, isInviteToken } from "./invite";

describe("invite links opened in the phone app", () => {
  it("accepts only a link token's shape", () => {
    expect(isInviteToken("e8c4e20a-69e0-4ff0-8470-afc2ed62207a")).toBe(true);
    expect(isInviteToken("not-a-link")).toBe(false);
    expect(isInviteToken("")).toBe(false);
  });

  it("someone not signed in is never in the plan", () => {
    expect(inviteAnswerOf("org", null, undefined)).toBe("none");
  });

  it("the organiser's own link is their plan", () => {
    expect(inviteAnswerOf("org", "org", undefined)).toBe("organiser");
  });

  it("a signed-in person who isn't in the plan yet can answer", () => {
    expect(inviteAnswerOf("org", "me", undefined)).toBe("none");
  });

  it("an invitation without an answer is still pending", () => {
    expect(inviteAnswerOf("org", "me", "pending")).toBe("pending");
    expect(inviteAnswerOf("org", "me", "invited")).toBe("pending");
  });

  it("an answer already given is kept", () => {
    expect(inviteAnswerOf("org", "me", "confirmed")).toBe("confirmed");
    expect(inviteAnswerOf("org", "me", "declined")).toBe("declined");
  });
});
