import { describe, expect, it } from "vitest";

import { canManagePlan, planLinkUrl, removalRefusal } from "./plan-link";

const ORGANISER = "11111111-1111-4111-8111-111111111111";
const GUEST = "22222222-2222-4222-8222-222222222222";

describe("who may create, read or turn off a plan's link", () => {
  it("lets the organiser", () => {
    expect(
      canManagePlan({ createdBy: ORGANISER, myRole: undefined }, ORGANISER),
    ).toBe(true);
  });
  it("lets a co-organiser", () => {
    expect(
      canManagePlan({ createdBy: ORGANISER, myRole: "co-admin" }, GUEST),
    ).toBe(true);
  });
  it("refuses a guest and someone who is not on the plan", () => {
    expect(
      canManagePlan({ createdBy: ORGANISER, myRole: "attendee" }, GUEST),
    ).toBe(false);
    expect(
      canManagePlan({ createdBy: ORGANISER, myRole: undefined }, GUEST),
    ).toBe(false);
    expect(canManagePlan({ createdBy: ORGANISER, myRole: null }, GUEST)).toBe(
      false,
    );
  });
});

describe("removing a guest", () => {
  it("allows an ordinary guest", () => {
    expect(
      removalRefusal(
        { createdBy: ORGANISER },
        { userId: GUEST, role: "attendee" },
      ),
    ).toBeNull();
  });
  it("never removes the organiser", () => {
    expect(
      removalRefusal(
        { createdBy: ORGANISER },
        { userId: ORGANISER, role: undefined },
      ),
    ).toBe("organiser");
  });
  it("never removes a co-organiser", () => {
    expect(
      removalRefusal(
        { createdBy: ORGANISER },
        { userId: GUEST, role: "co-admin" },
      ),
    ).toBe("co-organiser");
  });
  it("reports someone who is not on the plan", () => {
    expect(
      removalRefusal(
        { createdBy: ORGANISER },
        { userId: GUEST, role: undefined },
      ),
    ).toBe("not-on-plan");
  });
});

describe("the link people open", () => {
  it("is the website's invite page for that link", () => {
    expect(planLinkUrl("https://socali.lovable.app", "abc")).toBe(
      "https://socali.lovable.app/invite/event/abc",
    );
    expect(planLinkUrl("https://socali.lovable.app/", "abc")).toBe(
      "https://socali.lovable.app/invite/event/abc",
    );
  });
});
