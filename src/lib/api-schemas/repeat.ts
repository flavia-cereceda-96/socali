/** How a plan or unavailable time repeats. Shared by the server routes and their tests. */
import { z } from "zod/v4";

export const Repeat = z.enum(["daily", "weekly", "biweekly", "monthly"]);
export type Repeat = z.infer<typeof Repeat>;

export const isRepeat = (value: unknown): value is Repeat => Repeat.safeParse(value).success;

/** A vote before each date of a repeating plan: what the group is asked, and when it opens and closes. */
export const VoteEachTime = z.object({
  // The booked day, the booked time and what to do; at least one is asked.
  day: z.boolean().optional(),
  time: z.boolean().optional(),
  what: z.boolean().optional(),
  // How many days before the date voting opens and closes. 7 and 2 when left out.
  opensDaysBefore: z.number().int().min(1).max(30).optional(),
  closesDaysBefore: z.number().int().min(0).max(29).optional(),
});
export type VoteEachTime = z.infer<typeof VoteEachTime>;

export const VOTE_OPENS_DAYS = 7;
export const VOTE_CLOSES_DAYS = 2;
/** How far ahead a repeating plan or block can be given a last day. */
const MAX_UNTIL_DAYS = 366 * 3;
const DAY_MS = 86_400_000;

/** Why a repeat can't be saved, in plain words, or null when it can. */
export function repeatProblem(input: {
  date?: string | undefined;
  repeatUntil?: string | undefined;
  repeats: boolean;
}): string | null {
  if (!input.repeats) return input.repeatUntil ? "A last day needs something that repeats" : null;
  if (!input.date) return "Something that repeats needs a first day";
  if (input.repeatUntil && input.repeatUntil < input.date) return "The last day is before the first day";
  if (input.repeatUntil && (Date.parse(input.repeatUntil) - Date.parse(input.date)) / DAY_MS > MAX_UNTIL_DAYS)
    return "Choose a last day within three years";
  return null;
}

/** Why a vote before each date can't be saved, or null when it can. */
export function voteEachTimeProblem(
  vote: VoteEachTime | undefined,
  plan: { repeats: boolean; hasTime: boolean; hasPoll: boolean },
): string | null {
  if (plan.repeats && plan.hasPoll) return "A plan that repeats can't start with a vote; use a vote before each date";
  if (!vote) return null;
  if (!plan.repeats) return "A vote before each date needs a plan that repeats";
  if (!vote.day && !vote.time && !vote.what) return "Choose what the group votes on";
  if (vote.time && !plan.hasTime) return "Set a time before putting it to a vote";
  const opens = vote.opensDaysBefore ?? VOTE_OPENS_DAYS;
  const closes = vote.closesDaysBefore ?? VOTE_CLOSES_DAYS;
  if (closes >= opens) return "Voting has to close after it opens";
  return null;
}
