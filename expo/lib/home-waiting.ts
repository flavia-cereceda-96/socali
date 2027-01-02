import type { GetMeOutput, ListPlansOutput } from "@/lib/api.gen";

import { soonestPerSeries } from "./repeat";

type Plan = ListPlansOutput["plans"][number];
export type FriendRequest = NonNullable<GetMeOutput["friendRequests"]>[number];

/** One thing on Home that waits for the person: a vote, winners to pick, an invitation to answer, a friend request. */
export type WaitingItem =
  // On my own poll (`plan.isMine`) nobody else is asking: I haven't voted in it yet. With `plan.pollVoted`, I voted
  // on some questions and `plan.pollMissing` are still open.
  | { kind: "vote"; key: string; plan: Plan }
  // `closed`: the closing day is over. Otherwise everyone invited has voted before it.
  | { kind: "pick"; key: string; plan: Plan; closed: boolean }
  // `afterPoll`: the plan was set from a vote.
  | { kind: "answer"; key: string; plan: Plan; afterPoll: boolean }
  | { kind: "friend"; key: string; request: FriendRequest };

/** How many show before "Show all". */
export const WAITING_SHOWN = 3;

/**
 * What waits for the person on Home, in the order it is shown: polls to vote in (soonest closing first), their own
 * polls ready for picking the winners, invitations to answer, then friend requests. `today` is the local day, as
 * 2027-03-13. A plan whose poll is still open never asks for "going". A repeating plan asks for an answer on its
 * next date only; the later dates stay in the coming-up lists.
 */
export function waitingItems(plans: Plan[], requests: FriendRequest[], today: string): WaitingItem[] {
  const open = (plan: Plan) => plan.pollStatus === "open";
  const over = (plan: Plan) => !!plan.pollDeadline && plan.pollDeadline < today;

  const unfinished = (plan: Plan) => (plan.pollMissing?.length ?? 0) > 0;

  // My own poll is ready for its winners once the closing day is over or everyone invited has voted.
  const ready = (plan: Plan) => plan.isMine && open(plan) && (over(plan) || plan.pollEveryoneVoted === true);

  const votes = plans
    // A friend's poll I'm still to answer, or my own that I have not voted in and that is not yet waiting for its winners.
    // A vote on some questions only keeps the poll here until the others are answered.
    .filter((plan) => open(plan) && (!plan.pollVoted || unfinished(plan)) && !over(plan) && (plan.isMine ? !ready(plan) : plan.myStatus === "pending"))
    .map((plan, at) => ({ plan, at }))
    // No closing day sorts last; equal days keep the order they came in.
    .sort((a, b) => (a.plan.pollDeadline ?? "9999").localeCompare(b.plan.pollDeadline ?? "9999") || a.at - b.at)
    .map(({ plan }): WaitingItem => ({ kind: "vote", key: `vote-${plan.id}`, plan }));

  const picks = plans
    .filter(ready)
    .map((plan): WaitingItem => ({ kind: "pick", key: `pick-${plan.id}`, plan, closed: over(plan) }));

  const answers = soonestPerSeries(plans.filter((plan) => !plan.isMine && plan.myStatus === "pending" && !open(plan)))
    .map((plan): WaitingItem => ({ kind: "answer", key: `answer-${plan.id}`, plan, afterPoll: plan.pollStatus === "set" }));

  const friends = requests.map((request): WaitingItem => ({ kind: "friend", key: `friend-${request.id}`, request }));

  return [...votes, ...picks, ...answers, ...friends];
}

/** The plans Home lists under "Waiting for you" in place of its coming-up lists: votes to give and invitations to answer. */
export function waitingPlanIds(items: WaitingItem[]): Set<string> {
  return new Set(items.flatMap((item) => (item.kind === "vote" || item.kind === "answer" ? [item.plan.id] : [])));
}

/**
 * A poll still running that has nothing waiting for the person: they voted, or the closing day is over and the
 * organiser is picking. `closed`: the closing day is over.
 */
export type OpenPoll = { key: string; plan: Plan; closed: boolean };

/**
 * Home's "Open polls": every poll still open that the person is on and has not said no to, soonest closing first,
 * so anyone can look at the votes so far and change their own until voting closes. Polls already listed under
 * "Waiting for you" (a vote to give, winners to pick) are left out, so a plan shows once.
 */
export function openPolls(plans: Plan[], waiting: WaitingItem[], today: string): OpenPoll[] {
  const listed = new Set(waiting.flatMap((item) => (item.kind === "friend" ? [] : [item.plan.id])));
  return plans
    .filter((plan) => plan.pollStatus === "open" && plan.myStatus !== "declined" && !listed.has(plan.id))
    .map((plan, at) => ({ plan, at }))
    .sort((a, b) => (a.plan.pollDeadline ?? "9999").localeCompare(b.plan.pollDeadline ?? "9999") || a.at - b.at)
    .map(({ plan }) => ({ key: `poll-${plan.id}`, plan, closed: !!plan.pollDeadline && plan.pollDeadline < today }));
}
