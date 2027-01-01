import { expect, test } from "bun:test";

import { cleanIdeas, clock, pollDraftProblem, withVote } from "./polls";

const today = "2027-03-01";

test("two choices that are the same can't be sent", () => {
  expect(pollDraftProblem({ days: [{ first: "2027-03-13", last: null }, { first: "2027-03-13", last: null }] }, today)).toBe("same-days");
  expect(pollDraftProblem({ times: ["19:00", "19:00"] }, today)).toBe("same-times");
  expect(pollDraftProblem({ ideas: ["Pizza", " pizza"] }, today)).toBe("same-ideas");
});

test("a trip option has to end after it starts", () => {
  expect(pollDraftProblem({ days: [{ first: "2027-03-13", last: "2027-03-13" }, { first: "2027-03-20", last: "2027-03-22" }] }, today)).toBe(
    "last-before-first",
  );
  expect(pollDraftProblem({ days: [{ first: "2027-03-13", last: "2027-03-15" }, { first: "2027-03-20", last: "2027-03-22" }] }, today)).toBeNull();
});

test("what to do needs two ideas; empty lines don't count", () => {
  expect(pollDraftProblem({ ideas: ["Pizza", "  "] }, today)).toBe("few-ideas");
  expect(cleanIdeas([" Pizza ", "", "Sushi"])).toEqual(["Pizza", "Sushi"]);
  expect(pollDraftProblem({ ideas: ["Pizza", "Sushi", ""] }, today)).toBeNull();
});

test("the voting deadline can be today but not in the past", () => {
  expect(pollDraftProblem({ times: ["18:00", "20:00"], deadline: "2027-03-01" }, today)).toBeNull();
  expect(pollDraftProblem({ times: ["18:00", "20:00"], deadline: "2027-02-28" }, today)).toBe("deadline-past");
});

test("times are sent as 24-hour clock times", () => {
  expect(clock(new Date(2000, 0, 1, 9, 5))).toBe("09:05");
  expect(clock(new Date(2000, 0, 1, 19, 0))).toBe("19:00");
});

const options = [
  { id: "a", myVote: "yes" as const, yesCount: 2 },
  { id: "b", myVote: null, yesCount: 1 },
  { id: "c", myVote: null, yesCount: 0 },
];

test("people can tick every choice that works for them", () => {
  const after = withVote(options, "b");
  expect(after.map((o) => o.myVote)).toEqual(["yes", "yes", null]);
  expect(after.map((o) => o.yesCount)).toEqual([2, 2, 0]);
});

test("a second tap takes the tick away", () => {
  expect(withVote(options, "a").map((o) => [o.myVote, o.yesCount])).toEqual([[null, 1], [null, 1], [null, 0]]);
});

test("where only one may be picked, a new pick replaces the old one", () => {
  const after = withVote(options, "c", true);
  expect(after.map((o) => o.myVote)).toEqual([null, null, "yes"]);
  expect(after.map((o) => o.yesCount)).toEqual([1, 1, 1]);
});
