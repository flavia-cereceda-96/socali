import type { GetMeOutput, ListPlansOutput } from "@/lib/api.gen";

type Plan = ListPlansOutput["plans"][number];
export type FriendRequest = NonNullable<GetMeOutput["friendRequests"]>[number];

/** One thing on Home that waits for the person: a vote, winners to pick, an invitation to answer, a friend request. */
export type WaitingItem =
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
 * 2027-03-13. A plan whose poll is still open never asks for "going".
 */
export function waitingItems(plans: Plan[], requests: FriendRequest[], today: string): WaitingItem[] {
  const open = (plan: Plan) => plan.pollStatus === "open";
  const over = (plan: Plan) => !!plan.pollDeadline && plan.pollDeadline < today;

  const votes = plans
    .filter((plan) => !plan.isMine && open(plan) && plan.myStatus === "pending" && !plan.pollVoted && !over(plan))
    .map((plan, at) => ({ plan, at }))
    // No closing day sorts last; equal days keep the order they came in.
    .sort((a, b) => (a.plan.pollDeadline ?? "9999").localeCompare(b.plan.pollDeadline ?? "9999") || a.at - b.at)
    .map(({ plan }): WaitingItem => ({ kind: "vote", key: `vote-${plan.id}`, plan }));

  const picks = plans
    .filter((plan) => plan.isMine && open(plan) && (over(plan) || plan.pollEveryoneVoted === true))
    .map((plan): WaitingItem => ({ kind: "pick", key: `pick-${plan.id}`, plan, closed: over(plan) }));

  const answers = plans
    .filter((plan) => !plan.isMine && plan.myStatus === "pending" && !open(plan))
    .map((plan): WaitingItem => ({ kind: "answer", key: `answer-${plan.id}`, plan, afterPoll: plan.pollStatus === "set" }));

  const friends = requests.map((request): WaitingItem => ({ kind: "friend", key: `friend-${request.id}`, request }));

  return [...votes, ...picks, ...answers, ...friends];
}

/** The plans Home lists under "Waiting for you" in place of its coming-up lists: votes to give and invitations to answer. */
export function waitingPlanIds(items: WaitingItem[]): Set<string> {
  return new Set(items.flatMap((item) => (item.kind === "vote" || item.kind === "answer" ? [item.plan.id] : [])));
}
