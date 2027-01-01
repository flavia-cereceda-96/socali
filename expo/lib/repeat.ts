import { msg } from "./i18n-core";

/** How a plan or unavailable time repeats. */
export const REPEATS = ["daily", "weekly", "biweekly", "monthly"] as const;
export type Repeat = (typeof REPEATS)[number];

export const isRepeat = (value: unknown): value is Repeat => REPEATS.includes(value as Repeat);

/** The choices as the pickers show them, "Does not repeat" first. */
export const REPEAT_CHOICES: { value: Repeat | null; label: string }[] = [
  { value: null, label: msg("Does not repeat") },
  { value: "daily", label: msg("Every day") },
  { value: "weekly", label: msg("Every week") },
  { value: "biweekly", label: msg("Every 2 weeks") },
  { value: "monthly", label: msg("Every month") },
];

const SENTENCES: Record<Repeat, string> = {
  daily: msg("Repeats every day"),
  weekly: msg("Repeats every week"),
  biweekly: msg("Repeats every 2 weeks"),
  monthly: msg("Repeats every month"),
};

/** "Repeats every week", to pass through `t()`; null for something that doesn't repeat or a repeat this build doesn't know. */
export const repeatSentence = (repeat: string | null | undefined): string | null => (isRepeat(repeat) ? SENTENCES[repeat] : null);

/**
 * Of a repeating plan only the soonest date is kept; plans that don't repeat all stay. The order is kept, so
 * plans that come soonest first keep the next date of each repeating plan.
 */
export function soonestPerSeries<T extends { seriesId?: string | null | undefined }>(plans: T[]): T[] {
  const seen = new Set<string>();
  return plans.filter((plan) => {
    if (!plan.seriesId) return true;
    if (seen.has(plan.seriesId)) return false;
    seen.add(plan.seriesId);
    return true;
  });
}

/** The vote that opens before each date of a repeating plan, as New plan keeps it. */
export type VoteDraft = { on: boolean; day: boolean; time: boolean; what: boolean; opens: number; closes: number };

export const VOTE_OPENS_DAYS = 7;
export const VOTE_CLOSES_DAYS = 2;
export const MAX_OPENS_DAYS = 30;

export const emptyVote = (): VoteDraft => ({ on: false, day: true, time: false, what: true, opens: VOTE_OPENS_DAYS, closes: VOTE_CLOSES_DAYS });

/** Voting opens 1 to 30 days before the date; a closing day that no longer fits moves to the day after it opens. */
export function setOpens(draft: VoteDraft, opens: number): VoteDraft {
  const next = Math.min(MAX_OPENS_DAYS, Math.max(1, Math.round(opens)));
  return { ...draft, opens: next, closes: Math.min(draft.closes, next - 1) };
}

/** Voting closes on the date itself (0) or earlier, always after it opens. */
export function setCloses(draft: VoteDraft, closes: number): VoteDraft {
  return { ...draft, closes: Math.min(draft.opens - 1, Math.max(0, Math.round(closes))) };
}

/** What the group is asked: the time only when the plan has one. */
export function voteAsks(draft: VoteDraft, hasTime: boolean): { day: boolean; time: boolean; what: boolean } {
  return { day: draft.day, time: draft.time && hasTime, what: draft.what };
}

/** What New plan sends for the vote before each date; nothing when it is off or asks nothing. */
export function votePayload(
  draft: VoteDraft,
  hasTime: boolean,
): { day: boolean; time: boolean; what: boolean; opensDaysBefore: number; closesDaysBefore: number } | undefined {
  const asks = voteAsks(draft, hasTime);
  if (!draft.on || (!asks.day && !asks.time && !asks.what)) return undefined;
  return { ...asks, opensDaysBefore: draft.opens, closesDaysBefore: draft.closes };
}
