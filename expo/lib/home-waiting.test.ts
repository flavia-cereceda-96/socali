import { expect, test } from "bun:test";

import { WAITING_SHOWN, waitingItems, waitingPlanIds, type FriendRequest } from "./home-waiting";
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
  expect(pollSteps(["date", "time", "what"])).toEqual(["pick", "friends", "date", "time", "what", "closing"]);
  expect(pollSteps(["what", "date"])).toEqual(["pick", "friends", "date", "what", "closing"]);
  expect(pollSteps(["time", "what"])).toEqual(["pick", "time", "what", "closing"]);
  expect(pollSteps(["time"])).toEqual(["pick", "time", "closing"]);
  expect(pollSteps([])).toEqual(["pick", "closing"]);
});

test("Home lists votes, then winners to pick, then invitations, then friend requests", () => {
  const plans = [
    plan("invite", { date: "2027-01-16", dateConfirmed: true }),
    plan("mine-closed", { isMine: true, myStatus: "confirmed", pollStatus: "open", pollDeadline: "2027-01-07", pollVotedCount: 7, pollPeopleCount: 8 }),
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
  const mine = { isMine: true, myStatus: "confirmed", pollStatus: "open" } as const;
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
