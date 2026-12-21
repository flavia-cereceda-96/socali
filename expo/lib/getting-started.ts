/** The first steps of a new account, read from what the account already has: nothing is asked twice. */
export type StartStep = { id: "photo" | "friends" | "plan" | "holidays"; done: boolean };

export type StartFacts = {
  hasPhoto: boolean;
  friendCount: number;
  /** Requests the person sent that haven't been answered yet: looking for friends counts, even before a reply. */
  sentFriendRequests: number;
  plansMade: number;
  /** The person opened their long weekends from this list, on this phone. */
  seenLongWeekends: boolean;
};

export function startSteps(facts: StartFacts): StartStep[] {
  return [
    { id: "photo", done: facts.hasPhoto },
    { id: "friends", done: facts.friendCount > 0 || facts.sentFriendRequests > 0 },
    { id: "plan", done: facts.plansMade > 0 },
    { id: "holidays", done: facts.seenLongWeekends },
  ];
}

/** The steps stay on Home until every one is done or the person hides them. */
export function showStart(steps: StartStep[], hidden: boolean): boolean {
  return !hidden && steps.some((step) => !step.done);
}
