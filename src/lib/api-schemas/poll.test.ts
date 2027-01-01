import { describe, expect, it } from "vitest";

import {
  freeCount,
  hasPoll,
  isVotingClosed,
  optionDays,
  pollClosed,
  pollProblem,
  PollInput,
} from "./poll";

describe("poll rules", () => {
  it("a part of a poll needs at least two choices", () => {
    expect(
      PollInput.safeParse({ dates: [{ date: "2027-03-13" }] }).success,
    ).toBe(false);
    expect(
      PollInput.safeParse({
        dates: [{ date: "2027-03-13" }, { date: "2027-03-14" }],
      }).success,
    ).toBe(true);
    expect(PollInput.safeParse({ ideas: ["Bowling"] }).success).toBe(false);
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
