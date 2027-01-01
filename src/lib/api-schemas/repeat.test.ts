import { describe, expect, it } from "vitest";

import { repeatProblem, voteEachTimeProblem } from "./repeat";

describe("repeats", () => {
  it("needs a first day and a last day that is not before it", () => {
    expect(repeatProblem({ repeats: true, date: "2027-03-01" })).toBeNull();
    expect(repeatProblem({ repeats: true })).toMatch(/first day/);
    expect(repeatProblem({ repeats: true, date: "2027-03-01", repeatUntil: "2027-02-28" })).toMatch(/before/);
    expect(repeatProblem({ repeats: true, date: "2027-03-01", repeatUntil: "2027-03-01" })).toBeNull();
    expect(repeatProblem({ repeats: false, repeatUntil: "2027-03-01" })).toMatch(/repeats/);
  });
});

describe("a vote before each date", () => {
  const plan = { repeats: true, hasTime: true, hasPoll: false };
  it("is only for plans that repeat, and not together with a vote at the start", () => {
    expect(voteEachTimeProblem({ day: true }, plan)).toBeNull();
    expect(voteEachTimeProblem({ day: true }, { ...plan, repeats: false })).toMatch(/repeats/);
    expect(voteEachTimeProblem(undefined, { ...plan, hasPoll: true })).toMatch(/before each date/);
  });
  it("asks at least one thing, and the time only when the plan has one", () => {
    expect(voteEachTimeProblem({}, plan)).toMatch(/votes on/);
    expect(voteEachTimeProblem({ time: true }, { ...plan, hasTime: false })).toMatch(/time/);
    expect(voteEachTimeProblem({ what: true }, { ...plan, hasTime: false })).toBeNull();
  });
  it("opens 7 days and closes 2 days before by default, and closes after it opens", () => {
    expect(voteEachTimeProblem({ day: true, opensDaysBefore: 2 }, plan)).toMatch(/close/);
    expect(voteEachTimeProblem({ day: true, opensDaysBefore: 3 }, plan)).toBeNull();
    expect(voteEachTimeProblem({ day: true, opensDaysBefore: 5, closesDaysBefore: 5 }, plan)).toMatch(/close/);
  });
});
