/** Polls on a plan: the dates, the time and what to do. Shared by the server routes, the website and their tests. */
import { z } from "zod/v4";

const Clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const MAX_DATE_OPTIONS = 6;
export const MAX_TIME_OPTIONS = 6;
export const MAX_IDEAS = 8;
/** The longest stretch one date option can cover, first day to last. */
export const MAX_OPTION_DAYS = 31;
const DAY_MS = 86_400_000;

export const DateChoice = z.object({
  date: z.iso.date(),
  // The last day of an option that runs over several days, such as a trip.
  endDate: z.iso.date().optional(),
});
export type DateChoice = z.infer<typeof DateChoice>;

/** What the organiser puts to a vote when making a plan. Each part is optional; a part needs at least two choices. */
export const PollInput = z.object({
  dates: z.array(DateChoice).min(2).max(MAX_DATE_OPTIONS).optional(),
  times: z
    .array(z.object({ time: Clock, endTime: Clock.optional() }))
    .min(2)
    .max(MAX_TIME_OPTIONS)
    .optional(),
  ideas: z
    .array(z.string().trim().min(1).max(120))
    .min(2)
    .max(MAX_IDEAS)
    .optional(),
  // True when each person may pick only one idea; several by default.
  ideasPickOne: z.boolean().optional(),
  // The last day people can vote.
  deadline: z.iso.date().optional(),
});
export type PollInput = z.infer<typeof PollInput>;

/** Whether anything is put to a vote at all. */
export function hasPoll(poll: PollInput | undefined): boolean {
  return !!poll && (!!poll.dates || !!poll.times || !!poll.ideas);
}

/** Every day an option covers, first to last. */
export function optionDays(option: {
  date: string;
  endDate?: string | null | undefined;
}): string[] {
  const first = Date.parse(option.date);
  const last =
    option.endDate && option.endDate > option.date
      ? Date.parse(option.endDate)
      : first;
  const days: string[] = [];
  for (
    let at = first;
    at <= last && days.length < MAX_OPTION_DAYS;
    at += DAY_MS
  ) {
    days.push(new Date(at).toISOString().slice(0, 10));
  }
  return days;
}

const sameChoice = (a: DateChoice, b: DateChoice) =>
  a.date === b.date && (a.endDate ?? a.date) === (b.endDate ?? b.date);

/** Why one date option can't be used, or null when it can. */
export function dateChoiceProblem(option: DateChoice): string | null {
  if (option.endDate && option.endDate < option.date)
    return "A date option ends before it starts";
  if (
    option.endDate &&
    (Date.parse(option.endDate) - Date.parse(option.date)) / DAY_MS >=
      MAX_OPTION_DAYS
  ) {
    return "A date option can cover up to 31 days";
  }
  return null;
}

/** Why a poll can't be saved, in plain words, or null when it can. `today` is the organiser's day as 2027-03-13. */
export function pollProblem(poll: PollInput, today: string): string | null {
  for (const option of poll.dates ?? []) {
    const problem = dateChoiceProblem(option);
    if (problem) return problem;
  }
  const dates = poll.dates ?? [];
  if (dates.some((a, i) => dates.some((b, j) => j > i && sameChoice(a, b))))
    return "Two date options are the same";
  const times = poll.times ?? [];
  if (
    times.some((a, i) =>
      times.some(
        (b, j) => j > i && a.time === b.time && a.endTime === b.endTime,
      ),
    )
  ) {
    return "Two time options are the same";
  }
  const ideas = (poll.ideas ?? []).map((idea) => idea.trim().toLowerCase());
  if (new Set(ideas).size !== ideas.length) return "Two ideas are the same";
  if (poll.deadline && !hasPoll(poll))
    return "A voting deadline needs something to vote on";
  if (poll.deadline && poll.deadline < today)
    return "The voting deadline has already passed";
  return null;
}

/** Voting is open through the deadline day and closed from the day after. No deadline never closes. */
export function pollClosed(
  deadline: string | null | undefined,
  today: string,
): boolean {
  return !!deadline && today > deadline;
}

/**
 * How many of the chosen friends have nothing on during an option: free means free on every day it covers.
 * `busy` holds each friend's busy days; a friend without an entry counts as free.
 */
export function freeCount(
  option: DateChoice,
  friendIds: string[],
  busy: Map<string, Set<string>>,
): number {
  const days = optionDays(option);
  return friendIds.filter((id) => !days.some((day) => busy.get(id)?.has(day)))
    .length;
}

/** The database's own refusal once the deadline has passed. */
export function isVotingClosed(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  return (
    error?.code === "P0001" && /voting has closed/i.test(error.message ?? "")
  );
}
