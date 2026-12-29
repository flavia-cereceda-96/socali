import { describe, expect, it } from "vitest";

import { goingLabel, inviteDateLabel, inviteHasDate } from "./inviteDisplay";

describe("the date on the invite page", () => {
  it("says the date is to be decided while a date poll is open", () => {
    expect(
      inviteDateLabel({
        event_date: "2027-01-09",
        event_end_date: null,
        date_confirmed: false,
      }),
    ).toBe("Date to be decided");
  });
  it("says the date is to be decided when the plan has no date", () => {
    expect(
      inviteDateLabel({
        event_date: null,
        event_end_date: null,
        date_confirmed: true,
      }),
    ).toBe("Date to be decided");
    expect(
      inviteHasDate({
        event_date: null,
        event_end_date: null,
        date_confirmed: true,
      }),
    ).toBe(false);
  });
  it("shows the stored day itself, not the day before", () => {
    expect(
      inviteDateLabel(
        {
          event_date: "2027-01-09",
          event_end_date: null,
          date_confirmed: true,
        },
        "en-US",
      ),
    ).toBe("Saturday, January 9");
  });
  it("shows the first and the last day of a plan over several days", () => {
    expect(
      inviteDateLabel(
        {
          event_date: "2027-01-08",
          event_end_date: "2027-01-10",
          date_confirmed: true,
        },
        "en-US",
      ),
    ).toBe("Friday, January 8 – Sunday, January 10");
  });
  it("shows one day when the last day is the first", () => {
    expect(
      inviteDateLabel(
        {
          event_date: "2027-01-08",
          event_end_date: "2027-01-08",
          date_confirmed: true,
        },
        "en-US",
      ),
    ).toBe("Friday, January 8");
  });
});

describe("how many are going", () => {
  it("is a number only", () => {
    expect(goingLabel(4)).toBe("4 going");
    expect(goingLabel(0)).toBe("0 going");
    expect(goingLabel(null)).toBe("0 going");
  });
});
