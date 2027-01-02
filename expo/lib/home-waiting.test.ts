import { expect, test } from "bun:test";

import { WAITING_SHOWN, openPolls, waitingItems, waitingPlanIds, type FriendRequest } from "./home-waiting";
import { pollSteps } from "./polls";

type Plan = Parameters<typeof waitingItems>[0][number];

const TODAY = "2027-01-08";
const plan = (id: string, over: Partial<Plan> = {}): Plan => ({
  id,
  title: id,
  emoji: "🎉",
  date: null,
  endDate: null,
  time: null,
  endTime: null,
  location: null,
  dateConfirmed: false,
  isMine: false,
  myStatus: "pending",
  going: [],
  goingCount: 0,
  pollStatus: null,
  ...over,
});
const request = (id: string): FriendRequest => ({ id, from: { userId: `u-${id}`, name: "Jonas", username: "jonas", avatarUrl: null } });
const keys = (plans: Plan[], requests: FriendRequest[] = []) => waitingItems(plans, requests, TODAY).map((item) => item.key);

test("the poll steps put friends between the questions and the calendar, only with a vote on the day", () => {
  expect(pollSteps(["date", "time", "what"])).toEqual(["pick", "friends", "date", "time", "what", "mine", "closing"]);
  expect(pollSteps(["what", "date"])).toEqual(["pick", "friends", "date", "what", "mine", "closing"]);
  // The organiser's own vote comes after the options and before the closing day.
  expect(pollSteps(["time", "what"])).toEqual(["pick", "time", "what", "mine", "closing"]);
  expect(pollSteps(["time"])).toEqual(["pick", "time", "mine", "closing"]);
  expect(pollSteps([])).toEqual(["pick", "closing"]);
});

test("Home lists votes, then winners to pick, then invitations, then friend requests", () => {
  const plans = [
    plan("invite", { date: "2027-01-16", dateConfirmed: true }),
    plan("mine-closed", { isMine: true, myStatus: "confirmed", pollStatus: "open", pollDeadline: "2027-01-07", pollVoted: true, pollVotedCount: 7, pollPeopleCount: 8 }),
    plan("vote-late", { pollStatus: "open", pollDeadline: "2027-01-20" }),
    plan("set", { date: "2027-03-12", endDate: "2027-03-14", dateConfirmed: true, pollStatus: "set" }),
    plan("vote-soon", { pollStatus: "open", pollDeadline: "2027-01-09" }),
    plan("vote-open-end", { pollStatus: "open", pollDeadline: null }),
  ];
  expect(keys(plans, [request("r1")])).toEqual([
    "vote-vote-soon",
    "vote-vote-late",
    "vote-vote-open-end",
    "pick-mine-closed",
    "answer-invite",
    "answer-set",
    "friend-r1",
  ]);
  const items = waitingItems(plans, [request("r1")], TODAY);
  expect(items.find((item) => item.key === "answer-set")).toMatchObject({ afterPoll: true });
  expect(items.find((item) => item.key === "answer-invite")).toMatchObject({ afterPoll: false });
  expect(items.find((item) => item.key === "pick-mine-closed")).toMatchObject({ closed: true });
  expect(WAITING_SHOWN).toBe(3);
});

test("a vote leaves the list once it is sent, and when the closing day is over", () => {
  expect(keys([plan("voted", { pollStatus: "open", pollVoted: true })])).toEqual([]);
  expect(keys([plan("too-late", { pollStatus: "open", pollDeadline: "2027-01-07" })])).toEqual([]);
  // The closing day itself still counts.
  expect(keys([plan("last-day", { pollStatus: "open", pollDeadline: TODAY })])).toEqual(["vote-last-day"]);
});

test("a plan whose poll is open never asks for going", () => {
  const open = [
    plan("a", { pollStatus: "open" }),
    plan("b", { pollStatus: "open", pollVoted: true }),
    plan("c", { pollStatus: "open", pollDeadline: "2027-01-01" }),
  ];
  expect(waitingItems(open, [], TODAY).filter((item) => item.kind === "answer")).toEqual([]);
});

test("my own poll waits for winners only when voting is over or everyone invited has voted", () => {
  const mine = { isMine: true, myStatus: "confirmed", pollStatus: "open", pollVoted: true } as const;
  expect(keys([plan("running", { ...mine, pollDeadline: "2027-01-20", pollEveryoneVoted: false })])).toEqual([]);
  expect(keys([plan("no-friends", { ...mine, pollDeadline: null })])).toEqual([]);
  const early = waitingItems([plan("all-in", { ...mine, pollDeadline: "2027-01-20", pollEveryoneVoted: true })], [], TODAY);
  expect(early).toMatchObject([{ kind: "pick", closed: false }]);
  expect(keys([plan("set", { ...mine, pollStatus: "set", pollDeadline: "2027-01-01" })])).toEqual([]);
  // A friend's closed poll is not mine to settle.
  expect(keys([plan("theirs", { pollStatus: "open", pollDeadline: "2027-01-01", pollVoted: true })])).toEqual([]);
});

test("answered, declined and own plans don't wait, and only votes and invitations leave the coming-up lists", () => {
  expect(keys([plan("going", { myStatus: "confirmed" }), plan("own", { isMine: true, myStatus: "confirmed" })])).toEqual([]);
  const items = waitingItems(
    [plan("v", { pollStatus: "open" }), plan("i"), plan("p", { isMine: true, pollStatus: "open", pollEveryoneVoted: true })],
    [request("r")],
    TODAY,
  );
  expect([...waitingPlanIds(items)].sort()).toEqual(["i", "v"]);
});

test("plans from a server that doesn't send poll fields are plain invitations", () => {
  const { pollStatus: _none, ...old } = plan("old", { date: "2027-02-01" });
  expect(keys([old as Plan])).toEqual(["answer-old"]);
});

test("my own poll asks for my vote until I send it, and not once it waits for its winners", () => {
  const mine = { isMine: true, myStatus: "confirmed", pollStatus: "open" } as const;
  expect(keys([plan("unvoted", { ...mine, pollDeadline: "2027-01-20" })])).toEqual(["vote-unvoted"]);
  expect(keys([plan("voted", { ...mine, pollDeadline: "2027-01-20", pollVoted: true })])).toEqual([]);
  // Everyone invited has voted, or the closing day is over: one row, for the winners.
  expect(keys([plan("all-in", { ...mine, pollDeadline: "2027-01-20", pollEveryoneVoted: true })])).toEqual(["pick-all-in"]);
  expect(keys([plan("over", { ...mine, pollDeadline: "2027-01-07" })])).toEqual(["pick-over"]);
  // Mine and a friend's sort together, soonest closing first.
  expect(keys([plan("mine", { ...mine, pollDeadline: "2027-01-20" }), plan("theirs", { pollStatus: "open", pollDeadline: "2027-01-09" })])).toEqual([
    "vote-theirs",
    "vote-mine",
  ]);
});

test("Open polls lists every running poll that has nothing waiting, soonest closing first", () => {
  const plans = [
    plan("to-vote", { pollStatus: "open", pollDeadline: "2027-01-09" }),
    plan("voted-late", { pollStatus: "open", pollDeadline: "2027-01-20", pollVoted: true }),
    plan("mine", { isMine: true, myStatus: "confirmed", pollStatus: "open", pollDeadline: "2027-01-12", pollVoted: true, pollVotedCount: 3, pollPeopleCount: 8 }),
    plan("mine-ready", { isMine: true, myStatus: "confirmed", pollStatus: "open", pollVoted: true, pollEveryoneVoted: true }),
    plan("picking", { pollStatus: "open", pollDeadline: "2027-01-07", pollVoted: true }),
    plan("missed", { pollStatus: "open", pollDeadline: "2027-01-06" }),
    plan("declined", { pollStatus: "open", myStatus: "declined" }),
    plan("set", { pollStatus: "set", date: "2027-02-01" }),
    plan("plain", { date: "2027-02-02" }),
  ];
  const polls = openPolls(plans, waitingItems(plans, [], TODAY), TODAY);
  // Votes to give and winners to pick stay under "Waiting for you"; set, declined and plain plans are no open polls.
  expect(polls.map((poll) => poll.key)).toEqual(["poll-missed", "poll-picking", "poll-mine", "poll-voted-late"]);
  expect(polls.map((poll) => poll.closed)).toEqual([true, true, false, false]);
  expect(openPolls([], [], TODAY)).toEqual([]);
});

test("a repeating plan asks for an answer on its next date only; its later dates stay in the coming-up lists", () => {
  const plans = [
    plan("run-1", { date: "2027-01-14", dateConfirmed: true, seriesId: "run", repeat: "weekly" }),
    plan("dinner", { date: "2027-01-16", dateConfirmed: true }),
    plan("run-2", { date: "2027-01-21", dateConfirmed: true, seriesId: "run", repeat: "weekly" }),
    plan("run-3", { date: "2027-01-28", dateConfirmed: true, seriesId: "run", repeat: "weekly" }),
  ];
  expect(keys(plans)).toEqual(["answer-run-1", "answer-dinner"]);
  expect([...waitingPlanIds(waitingItems(plans, [], TODAY))]).toEqual(["run-1", "dinner"]);
  // Once the next date is answered, the one after it asks.
  const answered = plans.map((p) => (p.id === "run-1" ? { ...p, myStatus: "confirmed" as const } : p));
  expect(keys(answered)).toEqual(["answer-dinner", "answer-run-2"]);
});

test("a vote on one date of a repeating plan asks for a vote, never for going", () => {
  const plans = [plan("run-1", { date: "2027-01-14", seriesId: "run", repeat: "weekly", pollStatus: "open", pollDeadline: "2027-01-12" })];
  expect(keys(plans)).toEqual(["vote-run-1"]);
});

test("a vote on some questions only keeps the poll under Waiting for you, and out of Open polls", () => {
  const plans = [
    plan("half", { pollStatus: "open", pollDeadline: "2027-01-12", pollVoted: true, pollMissing: ["day", "time"] }),
    plan("done", { pollStatus: "open", pollDeadline: "2027-01-12", pollVoted: true, pollMissing: [] }),
    plan("mine-half", { isMine: true, myStatus: "confirmed", pollStatus: "open", pollDeadline: "2027-01-13", pollVoted: true, pollMissing: ["idea"] }),
    // After the closing day nothing can be added any more.
    plan("late", { pollStatus: "open", pollDeadline: "2027-01-07", pollVoted: true, pollMissing: ["day"] }),
  ];
  const waiting = waitingItems(plans, [], TODAY);
  expect(waiting.map((item) => item.key)).toEqual(["vote-half", "vote-mine-half"]);
  expect(openPolls(plans, waiting, TODAY).map((poll) => poll.key)).toEqual(["poll-late", "poll-done"]);
});
