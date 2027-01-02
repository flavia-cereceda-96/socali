import { describe, expect, it } from "vitest";

import { goingLabel, inviteDateLabel, inviteHasDate } from "./inviteDisplay";
import {
  hasInvitePoll,
  readInvitePolls,
  togglePick,
  voteByLabel,
} from "./inviteDisplay";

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

import { guestName, inviteShareText, inviteWhenLabel } from "./inviteDisplay";

describe("the short line on the invite card", () => {
  const day = {
    event_date: "2027-03-13",
    event_end_date: null,
    date_confirmed: true,
  };
  it("shows the day and the time", () => {
    expect(inviteWhenLabel({ ...day, event_time: "19:00:00" }, "en-GB")).toBe(
      "Sat 13 Mar, 19:00",
    );
  });
  it("shows the first and last day of a longer plan", () => {
    expect(
      inviteWhenLabel(
        { ...day, event_end_date: "2027-03-15", event_time: null },
        "en-GB",
      ),
    ).toBe("Sat 13 Mar – Mon 15 Mar");
  });
  it("says the date is to be decided while it is open", () => {
    expect(
      inviteWhenLabel(
        { ...day, date_confirmed: false, event_time: "19:00:00" },
        "en-GB",
      ),
    ).toBe("Date to be decided");
  });
});

describe("what a pasted link shows", () => {
  const info = {
    title: "Rooftop birthday",
    event_date: "2027-03-13",
    event_end_date: null,
    event_time: "19:00:00",
    date_confirmed: true,
    location: "Bar Lumen",
    going_count: 4,
    inviter_username: "maya",
    inviter_display_name: "Maya",
  };
  it("names who invited and the plan, with when, where and a count only", () => {
    expect(inviteShareText(info)).toEqual({
      title: "Maya invited you to Rooftop birthday",
      description:
        "Sat 13 Mar, 19:00 · Bar Lumen · 4 going. Tap to say if you're in, no account needed.",
    });
  });
  it("leaves out the count when nobody is going yet and falls back to the handle", () => {
    const text = inviteShareText({
      ...info,
      going_count: 0,
      inviter_display_name: " ",
      location: null,
    });
    expect(text.title).toBe("@maya invited you to Rooftop birthday");
    expect(text.description).toBe(
      "Sat 13 Mar, 19:00. Tap to say if you're in, no account needed.",
    );
  });
});

describe("the name an outside guest types", () => {
  it("is tidied, and refused when empty or longer than 40 characters", () => {
    expect(guestName("  Ana   Maria ")).toBe("Ana Maria");
    expect(guestName("   ")).toBeNull();
    expect(guestName("x".repeat(41))).toBeNull();
    expect(guestName("x".repeat(40))).toBe("x".repeat(40));
  });
});

describe("polls on the invite page", () => {
  const raw = {
    closed: false,
    deadline: "2027-03-10",
    whatMulti: false,
    dates: [
      {
        id: "d1",
        date: "2027-03-13",
        endDate: null,
        startTime: null,
        endTime: null,
        yes: 3,
        mine: true,
      },
      {
        id: "d2",
        date: "2027-03-19",
        endDate: "2027-03-21",
        startTime: null,
        endTime: null,
        yes: 1,
        mine: false,
      },
    ],
    times: [
      { id: "t1", startTime: "19:00", endTime: "22:00", yes: 2, mine: false },
    ],
    ideas: [{ id: "w1", title: "Bowling", yes: 0, mine: false }],
  };

  it("shows each choice with a count and never a name", () => {
    const polls = readInvitePolls(raw, "en-GB");
    expect(polls.dates.map((o) => [o.label, o.yes, o.mine])).toEqual([
      ["Sat 13 Mar", 3, true],
      ["Fri 19 Mar – Sun 21 Mar", 1, false],
    ]);
    expect(polls.times[0]?.label).toBe("19:00 – 22:00");
    expect(polls.ideas[0]?.label).toBe("Bowling");
    expect(Object.keys(polls.dates[0] ?? {}).sort()).toEqual([
      "addedByMe",
      "id",
      "label",
      "mine",
      "yes",
    ]);
  });

  it("a plan without polls, or an unexpected answer, shows no poll", () => {
    expect(hasInvitePoll(readInvitePolls(null))).toBe(false);
    expect(
      hasInvitePoll(
        readInvitePolls({ dates: "x", ideas: [{ title: "No id" }] }),
      ),
    ).toBe(false);
    expect(hasInvitePoll(readInvitePolls(raw))).toBe(true);
  });

  it("says when voting ends and when it has ended", () => {
    expect(voteByLabel(readInvitePolls(raw), "en-GB")).toBe(
      "Vote by the end of Wed 10 Mar",
    );
    expect(voteByLabel(readInvitePolls({ ...raw, closed: true }))).toBe(
      "Voting has closed",
    );
    expect(voteByLabel(readInvitePolls({ ...raw, deadline: null }))).toBeNull();
  });

  it("several choices can be ticked, or only one where one may be picked", () => {
    expect(togglePick(["a"], "b", true)).toEqual(["a", "b"]);
    expect(togglePick(["a", "b"], "a", true)).toEqual(["b"]);
    expect(togglePick(["a"], "b", false)).toEqual(["b"]);
    expect(togglePick(["b"], "b", false)).toEqual([]);
  });
});

import {
  byVotes,
  canAddInviteOption,
  closesLabel,
  invitePhase,
  inviteQuestions,
  newOptionLabel,
  newOptionProblem,
} from "./inviteDisplay";

describe("voting through the link, in two phases", () => {
  const raw = {
    closed: false,
    deadline: "2027-02-28",
    whatMulti: false,
    status: "open",
    guestsCanAdd: true,
    voted: 5,
    me: { name: "Nina", status: "pending", voted: true },
    dates: [
      { id: "d1", date: "2027-03-12", yes: 2, mine: false },
      { id: "d2", date: "2027-03-13", yes: 4, mine: true, addedByMe: true },
    ],
    times: [],
    ideas: [{ id: "w1", title: "Bowling", yes: 3, mine: false }],
  };
  const polls = readInvitePolls(raw, "en-GB");

  it("asks only the questions that are in the poll, one per screen", () => {
    expect(inviteQuestions(polls).map((q) => q.kind)).toEqual(["date", "what"]);
    expect(inviteQuestions(polls)[1]?.multi).toBe(false);
    expect(inviteQuestions(polls)[1]?.hint).toBe("Pick the one you like best.");
  });

  it("knows the phase: voting, closed and waiting, or set", () => {
    expect(invitePhase(polls)).toBe("voting");
    expect(invitePhase(readInvitePolls({ ...raw, closed: true }))).toBe("closed");
    expect(invitePhase(readInvitePolls({ ...raw, status: "set" }))).toBe("set");
    // A plan without the poll status keeps the page it always had.
    expect(invitePhase(readInvitePolls({ ...raw, status: null }))).toBe("none");
    expect(invitePhase(null)).toBe("none");
  });

  it("someone who voted is still to answer, never going", () => {
    expect(polls.me).toEqual({ name: "Nina", status: "pending", voted: true, missing: [] });
    expect(polls.voted).toBe(5);
    expect(closesLabel(polls, "en-GB")).toBe("Closes Sun 28 Feb");
  });

  it("lets a visitor add one option per question, only when the organiser allowed it", () => {
    const [days, ideas] = inviteQuestions(polls);
    if (!days || !ideas) throw new Error("questions missing");
    // They already added a day from this browser.
    expect(canAddInviteOption(polls, days, [])).toBe(false);
    expect(canAddInviteOption(polls, ideas, [])).toBe(true);
    expect(canAddInviteOption(polls, ideas, [{ kind: "what", label: "Karaoke", title: "Karaoke" }])).toBe(false);
    expect(canAddInviteOption(readInvitePolls({ ...raw, guestsCanAdd: false }), ideas, [])).toBe(false);
  });

  it("refuses a typed option that is empty, in the past or already there", () => {
    const [days, ideas] = inviteQuestions(polls);
    if (!days || !ideas) throw new Error("questions missing");
    const today = "2027-02-01";
    expect(newOptionProblem({ kind: "what", label: "bowling", title: "bowling" }, ideas, today)).toBe("That is already an option.");
    expect(newOptionProblem({ kind: "what", label: "", title: " " }, ideas, today)).toBe("Type an idea of up to 80 characters.");
    expect(newOptionProblem({ kind: "date", label: "x", date: "2027-01-31" }, days, today)).toBe("Choose a day that hasn't passed.");
    expect(newOptionProblem({ kind: "what", label: "Karaoke", title: "Karaoke" }, ideas, today)).toBeNull();
    expect(newOptionLabel({ kind: "date", date: "2027-03-20", endDate: "2027-03-21" }, "en-GB")).toBe("Sat 20 Mar – Sun 21 Mar");
    expect(newOptionLabel({ kind: "time", startTime: "19:00", endTime: "22:00" })).toBe("19:00 – 22:00");
  });

  it("lists results with the most voted first", () => {
    expect(byVotes(polls.dates).map((o) => o.id)).toEqual(["d2", "d1"]);
  });
});

describe("questions a link visitor passed, and \"none of these\"", () => {
  it("reads which questions are still open for this browser and how many said none of these", () => {
    const polls = readInvitePolls({
      status: "open",
      voted: 2,
      partial: 1,
      none: { date: 1, time: 0, what: 2 },
      me: { name: "Remaz", status: "pending", voted: true, missing: ["date", "time", "other"] },
    });
    expect(polls.me?.missing).toEqual(["date", "time"]);
    expect(polls.none).toEqual({ date: 1, time: 0, what: 2 });
    expect(polls.partial).toBe(1);
    // An older answer without these reads as nothing open and nobody on "none of these".
    const old = readInvitePolls({ status: "open", voted: 1, me: { name: "Remaz", status: "pending", voted: true } });
    expect(old.me?.missing).toEqual([]);
    expect(old.none).toEqual({ date: 0, time: 0, what: 0 });
  });
});
