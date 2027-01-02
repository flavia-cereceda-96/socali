import { expect, test } from "bun:test";

import {
  busyOn,
  cleanIdeas,
  clock,
  dayBeforeReminderPossible,
  emptyPoll,
  freeLegend,
  freeLevel,
  leaders,
  ownVote,
  pollDraftProblem,
  pollPayload,
  tickNone,
  answeredQuestions,
  tickOption,
  tickOwn,
  toggleDay,
  toggleTimeChip,
  voteShare,
  withVote,
  worksFor,
  type PollPart,
} from "./polls";

const today = "2027-03-01";
const day = (first: string, last: string | null = null) => ({ first, last });

test("a question needs two options, or one when friends can add their own", () => {
  const one = { ...emptyPoll(), parts: ["date" as const], days: [day("2027-03-13")] };
  expect(pollDraftProblem(one, today)).toBe("few-days");
  expect(pollDraftProblem({ ...one, guestsCanAdd: true }, today)).toBeNull();
  expect(pollDraftProblem({ ...emptyPoll(), parts: ["what"], ideas: ["Pizza", "  "] }, today)).toBe("few-ideas");
  expect(pollDraftProblem({ ...emptyPoll(), parts: ["time"], times: [{ label: null, start: "19:00", end: null }] }, today)).toBe("few-times");
  expect(pollDraftProblem(emptyPoll(), today)).toBe("no-parts");
});

test("two options that are the same can't be sent", () => {
  expect(pollDraftProblem({ ...emptyPoll(), parts: ["what"], ideas: ["Pizza", " pizza"] }, today)).toBe("same-ideas");
  expect(
    pollDraftProblem(
      { ...emptyPoll(), parts: ["time"], times: [{ label: null, start: "19:00", end: null }, { label: "evening", start: "19:00", end: null }] },
      today,
    ),
  ).toBe("same-times");
});

test("voting can't close in the past or after the first proposed day", () => {
  const poll = { ...emptyPoll(), parts: ["date" as const], days: [day("2027-03-13"), day("2027-03-20")] };
  expect(pollDraftProblem({ ...poll, deadline: "2027-02-27" }, today)).toBe("deadline-past");
  expect(pollDraftProblem({ ...poll, deadline: "2027-03-14" }, today)).toBe("deadline-after-first-day");
  expect(pollDraftProblem({ ...poll, deadline: "2027-03-13" }, today)).toBeNull();
  expect(pollDraftProblem({ ...poll, deadline: today }, today)).toBeNull();
});

test("a tap on a day adds it, a second tap removes it, and six is the limit", () => {
  let days = toggleDay([], day("2027-03-13"));
  days = toggleDay(days, day("2027-03-12"));
  expect(days.map((d) => d.first)).toEqual(["2027-03-12", "2027-03-13"]);
  expect(toggleDay(days, day("2027-03-13")).map((d) => d.first)).toEqual(["2027-03-12"]);
  const six = ["01", "02", "03", "04", "05", "06"].map((d) => day(`2027-04-${d}`));
  expect(toggleDay(six, day("2027-04-07"))).toHaveLength(6);
});

test("quick times add their hours and come off again", () => {
  const times = toggleTimeChip([], "lunch");
  expect(times).toEqual([{ label: "lunch", start: "13:00", end: "16:00" }]);
  expect(toggleTimeChip(times, "lunch")).toEqual([]);
});

test("only the ticked questions are sent", () => {
  const sent = pollPayload({
    ...emptyPoll(),
    parts: ["time"],
    days: [day("2027-03-13")],
    times: [{ label: null, start: "19:00", end: "22:00" }, { label: null, start: "13:00", end: null }],
    guestsCanAdd: true,
    remindDayBefore: false,
  });
  expect(sent).toEqual({
    times: [{ time: "19:00", endTime: "22:00" }, { time: "13:00" }],
    guestsCanAdd: true,
    remindDayBefore: false,
    remindClosingDay: true,
    myVotes: { times: [0, 1] },
  });
});

test("the organiser votes first: every option is theirs until they untick it, and the vote goes out with the poll", () => {
  const draft = {
    ...emptyPoll(),
    parts: ["date", "what"] as PollPart[],
    days: [day("2027-03-13"), day("2027-03-19", "2027-03-21")],
    times: [{ label: null, start: "19:00", end: null }],
    ideas: ["Bowling", "Picnic", "Cinema"],
  };
  // Only the questions asked are voted on.
  expect(ownVote(draft)).toEqual({ days: [true, true], ideas: [true, true, true] });
  const unticked = tickOwn(tickOwn(draft, "date", "2027-03-19|2027-03-21"), "what", "picnic");
  expect(ownVote(unticked)).toEqual({ days: [true, false], ideas: [true, false, true] });
  expect(pollPayload(unticked).myVotes).toEqual({ dates: [0], ideas: [0, 2] });
  // A second tap ticks it again, and an option added later counts until it is unticked.
  expect(ownVote(tickOwn(unticked, "what", "picnic")).ideas).toEqual([true, true, true]);
  expect(ownVote({ ...unticked, days: [...unticked.days, day("2027-03-27")] }).days).toEqual([true, false, true]);
  // Unticking everything is "none of these": an empty list, still a vote.
  expect(pollPayload(tickOwn(unticked, "date", "2027-03-13|2027-03-13")).myVotes.dates).toEqual([]);
});

test("where friends pick just one idea, so does the organiser", () => {
  const draft = { ...emptyPoll(), parts: ["what"] as PollPart[], ideas: ["Bowling", "Picnic", "Cinema"], pickOne: true };
  expect(ownVote(draft).ideas).toEqual([true, false, false]);
  const moved = tickOwn(draft, "what", "cinema");
  expect(ownVote(moved).ideas).toEqual([false, false, true]);
  expect(pollPayload(moved).myVotes).toEqual({ ideas: [2] });
  // A tap on the picked idea clears the pick.
  expect(ownVote(tickOwn(moved, "what", "cinema")).ideas).toEqual([false, false, false]);
});

test("calendar colours: green for most free, yellow for around half, peach for fewer", () => {
  expect(freeLevel(6, 7)).toBe("most");
  expect(freeLevel(5, 7)).toBe("half");
  expect(freeLevel(4, 7)).toBe("half");
  expect(freeLevel(3, 7)).toBe("few");
  expect(freeLegend(7)).toEqual({ most: [6, 7], half: [4, 5], few: 3 });
});

test("the day-before reminder is hidden when voting closes today or tomorrow", () => {
  expect(dayBeforeReminderPossible("2027-03-01", "2027-03-01", "2027-03-02")).toBe(false);
  expect(dayBeforeReminderPossible("2027-03-02", "2027-03-01", "2027-03-02")).toBe(false);
  expect(dayBeforeReminderPossible("2027-03-03", "2027-03-01", "2027-03-02")).toBe(true);
  expect(dayBeforeReminderPossible(null, "2027-03-01", "2027-03-02")).toBe(false);
});

test("the winner sheet preselects the most voted, the earliest on a tie, nothing without votes", () => {
  const options = [
    { id: "a", yesCount: 2 },
    { id: "b", yesCount: 5 },
    { id: "c", yesCount: 5 },
  ];
  expect(leaders(options)).toEqual({ leadIds: ["b", "c"], preselect: "b" });
  expect(leaders(options.map((o) => ({ ...o, yesCount: 0 })))).toEqual({ leadIds: [], preselect: null });
});

test("a combination works for the people who ticked every part of it", () => {
  const ballots = [
    { dateIds: ["d1"], timeIds: ["t1", "t2"], ideaIds: ["w1"] },
    { dateIds: ["d1", "d2"], timeIds: ["t2"], ideaIds: [] },
    { dateIds: [], timeIds: [], ideaIds: [] },
  ];
  expect(worksFor(ballots, { dateId: "d1", timeId: "t2" })).toBe(2);
  expect(worksFor(ballots, { dateId: "d1", timeId: "t2", ideaId: "w1" })).toBe(1);
});

test("bars fill by share of the people who voted", () => {
  expect(voteShare(2, 4)).toBe(0.5);
  expect(voteShare(5, 4)).toBe(1);
  expect(voteShare(1, 0)).toBe(0);
});

test("none of these clears the ticks, and a tick clears none of these", () => {
  const ticked = tickOption({ ids: [], none: false }, "a");
  expect(tickNone(ticked)).toEqual({ ids: [], none: true });
  expect(tickOption({ ids: [], none: true }, "b")).toEqual({ ids: ["b"], none: false });
  expect(tickOption({ ids: ["a"], none: false }, "b", true)).toEqual({ ids: ["b"], none: false });
});

test("a day is busy when one of my other plans covers it", () => {
  const plans = [
    { id: "p1", title: "Climbing", date: "2027-03-12", endDate: null, time: "19:00", endTime: "21:00" },
    { id: "p2", title: "Trip", date: "2027-03-19", endDate: "2027-03-21", time: null, endTime: null },
  ];
  expect(busyOn(["2027-03-12"], plans, "x")?.title).toBe("Climbing");
  expect(busyOn(["2027-03-13"], plans, "x")).toBeNull();
  expect(busyOn(["2027-03-20", "2027-03-21"], plans, "x")?.title).toBe("Trip");
  expect(busyOn(["2027-03-12"], plans, "p1")).toBeNull();
});

test("helpers for plans without the two-phase poll still work", () => {
  expect(cleanIdeas([" Bowling ", "", "Pizza"])).toEqual(["Bowling", "Pizza"]);
  expect(clock(new Date(2000, 0, 1, 9, 5))).toBe("09:05");
  const options = [
    { id: "a", myVote: "yes", yesCount: 1 },
    { id: "b", myVote: null, yesCount: 0 },
  ];
  expect(withVote(options, "b", true)).toEqual([
    { id: "a", myVote: null, yesCount: 0 },
    { id: "b", myVote: "yes", yesCount: 1 },
  ]);
});

test("a question passed without a tick or \"None of these\" is not answered", () => {
  const answers = { day: { ids: ["d1"], none: false }, time: { ids: [], none: false }, idea: { ids: [], none: true } };
  expect(answeredQuestions(["day", "time", "idea"], answers)).toEqual(["day", "idea"]);
  // Only the questions the poll asks are named.
  expect(answeredQuestions(["time"], answers)).toEqual([]);
});
