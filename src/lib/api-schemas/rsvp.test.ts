import { describe, expect, it } from "vitest";

import { isFirstReply } from "./rsvp";

describe("first reply to an invitation", () => {
  it("is true the first time the person answers", () => {
    expect(isFirstReply("pending")).toBe(true);
    expect(isFirstReply("suggested")).toBe(true);
  });
  it("is false when they change an answer", () => {
    expect(isFirstReply("confirmed")).toBe(false);
    expect(isFirstReply("declined")).toBe(false);
    expect(isFirstReply("maybe")).toBe(false);
  });
});
