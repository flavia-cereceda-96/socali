import { describe, expect, it } from "vitest";

import {
  freeCount,
  hasPoll,
  isVotingClosed,
  optionDays,
  pollClosed,
  pollProblem,
  PollInput,
  isStillVoting,
  leaders,
  nextReminderDay,
  voteShare,
  worksFor,
} from "./poll";

describe("poll rules", () => {
  it("a question needs two options, or one when friends can add their own", () => {
    const today = "2027-03-01";
    expect(pollProblem({ dates: [{ date: "2027-03-13" }] }, today)).toBe(
      "Add at least two days to vote on",
    );
    expect(
      pollProblem({ dates: [{ date: "2027-03-13" }], guestsCanAdd: true }, today),
    ).toBeNull();
    expect(pollProblem({ ideas: ["Bowling"] }, today)).toBe(
      "Add at least two ideas to vote on",
    );
    expect(pollProblem({ times: [{ time: "18:00" }] }, today)).toBe(
      "Add at least two times to vote on",
    );
    expect(PollInput.safeParse({ dates: [] }).success).toBe(false);
    expect(
      PollInput.safeParse({
        dates: [{ date: "2027-03-13" }, { date: "2027-03-14" }],
      }).success,
    ).toBe(true);
    expect(
      PollInput.safeParse({ times: [{ time: "18:00" }, { time: "25:00" }] })
        .success,
    ).toBe(false);
  });

  it("a poll can cover one, two or all three of date, time and what to do", () => {
    expect(hasPoll(undefined)).toBe(false);
    expect(hasPoll({})).toBe(false);
    expect(hasPoll({ times: [{ time: "18:00" }, { time: "20:00" }] })).toBe(
      true,
    );
    expect(
      hasPoll({
        dates: [{ date: "2027-03-13" }, { date: "2027-03-14" }],
        ideas: ["Bowling", "Pizza"],
      }),
    ).toBe(true);
  });

  it("voting stays open through the deadline day and closes the day after", () => {
    expect(pollClosed("2027-03-10", "2027-03-09")).toBe(false);
    expect(pollClosed("2027-03-10", "2027-03-10")).toBe(false);
    expect(pollClosed("2027-03-10", "2027-03-11")).toBe(true);
    expect(pollClosed(null, "2027-03-11")).toBe(false);
  });

  it("refuses repeated choices, backwards trips and a deadline in the past", () => {
    const today = "2027-03-01";
    expect(
      pollProblem(
        { dates: [{ date: "2027-03-13" }, { date: "2027-03-13" }] },
        today,
      ),
    ).toMatch(/same/);
    expect(
      pollProblem(
        {
          dates: [
            { date: "2027-03-13", endDate: "2027-03-12" },
            { date: "2027-03-20" },
          ],
        },
        today,
      ),
    ).toMatch(/ends before/);
    expect(pollProblem({ ideas: ["Pizza", " pizza "] }, today)).toMatch(/same/);
    expect(
      pollProblem({ ideas: ["Pizza", "Sushi"], deadline: "2027-02-28" }, today),
    ).toMatch(/passed/);
    expect(pollProblem({ deadline: "2027-03-05" }, today)).toMatch(
      /something to vote on/,
    );
    expect(
      pollProblem(
        {
          dates: [
            { date: "2027-03-13", endDate: "2027-03-15" },
            { date: "2027-03-13" },
          ],
          deadline: today,
        },
        today,
      ),
    ).toBeNull();
  });

  it("a trip option covers every day from the first to the last", () => {
    expect(optionDays({ date: "2027-03-13" })).toEqual(["2027-03-13"]);
    expect(optionDays({ date: "2027-02-27", endDate: "2027-03-01" })).toEqual([
      "2027-02-27",
      "2027-02-28",
      "2027-03-01",
    ]);
  });

  it("a friend is free for an option only when free on every day it covers", () => {
    const busy = new Map([
      ["ana", new Set(["2027-03-14"])],
      ["ben", new Set(["2027-03-20"])],
    ]);
    const friends = ["ana", "ben", "cy"];
    expect(freeCount({ date: "2027-03-13" }, friends, busy)).toBe(3);
    expect(
      freeCount({ date: "2027-03-13", endDate: "2027-03-15" }, friends, busy),
    ).toBe(2);
    expect(freeCount({ date: "2027-03-20" }, friends, busy)).toBe(2);
  });

  it("recognises the database's voting-closed refusal only", () => {
    expect(
      isVotingClosed({ code: "P0001", message: "Voting has closed." }),
    ).toBe(true);
    expect(
      isVotingClosed({
        code: "P0001",
        message: "This invite isn't available.",
      }),
    ).toBe(false);
    expect(isVotingClosed(null)).toBe(false);
  });
});

describe("two-phase poll rules", () => {
  it("voting can't close after the first proposed day", () => {
    const poll = { dates: [{ date: "2027-03-13" }, { date: "2027-03-20" }] };
    expect(pollProblem({ ...poll, deadline: "2027-03-14" }, "2027-03-01")).toBe(
      "Voting has to close on or before the first proposed day",
    );
    expect(
      pollProblem({ ...poll, deadline: "2027-03-13" }, "2027-03-01"),
    ).toBeNull();
  });

  it("the next reminder is the day before, then the closing day, then none", () => {
    expect(nextReminderDay("2027-02-28", true, true, "2027-02-20")).toBe("2027-02-27");
    expect(nextReminderDay("2027-02-28", false, true, "2027-02-20")).toBe("2027-02-28");
    expect(nextReminderDay("2027-02-28", true, true, "2027-02-28")).toBe("2027-02-28");
    expect(nextReminderDay("2027-02-28", true, false, "2027-02-28")).toBeNull();
    expect(nextReminderDay("2027-02-28", true, true, "2027-03-01")).toBeNull();
    expect(nextReminderDay(null, true, true, "2027-02-20")).toBeNull();
  });

  it("the winner sheet preselects the most voted, the earliest on a tie, nothing without votes", () => {
    const options = [
      { id: "a", yesCount: 2 },
      { id: "b", yesCount: 5 },
      { id: "c", yesCount: 5 },
    ];
    expect(leaders(options)).toEqual({ leadIds: ["b", "c"], preselect: "b" });
    expect(leaders([{ id: "a", yesCount: 0 }])).toEqual({ leadIds: [], preselect: null });
  });

  it("a combination works for the people who ticked every part of it", () => {
    const ballots = [
      { dateIds: ["d1"], timeIds: ["t1"], ideaIds: [] },
      { dateIds: ["d1", "d2"], timeIds: ["t2"], ideaIds: [] },
    ];
    expect(worksFor(ballots, { dateId: "d1", timeId: "t2" })).toBe(1);
    expect(worksFor(ballots, { dateId: "d1" })).toBe(2);
  });

  it("bars fill by share of the people who voted", () => {
    expect(voteShare(2, 4)).toBe(0.5);
    expect(voteShare(3, 0)).toBe(0);
  });

  it("recognises the database's refusal to mark someone going while the group votes", () => {
    expect(
      isStillVoting({ code: "P0001", message: "The group is still voting. You can say you're going once the plan is set." }),
    ).toBe(true);
    expect(isStillVoting({ code: "P0001", message: "Voting has closed." })).toBe(false);
  });
});
