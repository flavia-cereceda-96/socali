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
  dates: z.array(DateChoice).min(1).max(MAX_DATE_OPTIONS).optional(),
  times: z
    .array(z.object({ time: Clock, endTime: Clock.optional() }))
    .min(1)
    .max(MAX_TIME_OPTIONS)
    .optional(),
  ideas: z
    .array(z.string().trim().min(1).max(120))
    .min(1)
    .max(MAX_IDEAS)
    .optional(),
  // True when each person may pick only one idea; several by default.
  ideasPickOne: z.boolean().optional(),
  // The last day people can vote.
  deadline: z.iso.date().optional(),
  // True when friends may add one day, one time and one idea each; only the organisers add options otherwise.
  guestsCanAdd: z.boolean().optional(),
  // Reminders for people who haven't voted: the day before voting closes and the morning it closes. On by default.
  remindDayBefore: z.boolean().optional(),
  remindClosingDay: z.boolean().optional(),
  // The organiser's own vote, sent with the poll so it opens with their vote in: for each question, the positions
  // (from 0) of the options above that work for them. A question left out is not answered; an empty list is
  // "none of these". Without it the organiser has not voted yet.
  myVotes: z
    .object({
      dates: z.array(z.number().int().min(0)).max(MAX_DATE_OPTIONS).optional(),
      times: z.array(z.number().int().min(0)).max(MAX_TIME_OPTIONS).optional(),
      ideas: z.array(z.number().int().min(0)).max(MAX_IDEAS).optional(),
    })
    .optional(),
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
  // A question needs two choices to vote on; one is enough when friends can add their own.
  const least = poll.guestsCanAdd ? 1 : 2;
  if (poll.dates && poll.dates.length < least)
    return "Add at least two days to vote on";
  if (poll.times && poll.times.length < least)
    return "Add at least two times to vote on";
  if (poll.ideas && poll.ideas.length < least)
    return "Add at least two ideas to vote on";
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
  const firstDay = (poll.dates ?? []).map((o) => o.date).sort()[0];
  if (poll.deadline && firstDay && poll.deadline > firstDay)
    return "Voting has to close on or before the first proposed day";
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

/** The database's refusal to mark someone as going while the group is still voting. */
export function isStillVoting(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  return error?.code === "P0001" && /still voting/i.test(error.message ?? "");
}

export const STILL_VOTING =
  "The group is still voting. You can say you're going once the plan is set.";

/** The day after `day` (2027-03-13), shifted by `by` days. */
export function shiftDay(day: string, by: number): string {
  return new Date(Date.parse(day) + by * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The day Cali next reminds people who haven't voted, or null when no reminder is left: the day before voting
 * closes, then the closing day itself, each only when its switch is on and the day hasn't passed.
 */
export function nextReminderDay(
  deadline: string | null | undefined,
  remindDayBefore: boolean,
  remindClosingDay: boolean,
  today: string,
): string | null {
  if (!deadline) return null;
  const before = shiftDay(deadline, -1);
  if (remindDayBefore && before >= today) return before;
  if (remindClosingDay && deadline >= today) return deadline;
  return null;
}

export type Ballot = { dateIds: string[]; timeIds: string[]; ideaIds: string[] };
export type WinnerPick = {
  dateId?: string | null | undefined;
  timeId?: string | null | undefined;
  ideaId?: string | null | undefined;
};

/** For how many of the people who voted the whole chosen combination works. A question that isn't picked is skipped. */
export function worksFor(ballots: Ballot[], pick: WinnerPick): number {
  return ballots.filter(
    (b) =>
      (!pick.dateId || b.dateIds.includes(pick.dateId)) &&
      (!pick.timeId || b.timeIds.includes(pick.timeId)) &&
      (!pick.ideaId || b.ideaIds.includes(pick.ideaId)),
  ).length;
}

/**
 * The options with the most votes and the one to preselect: the first of them in the order shown (the earliest).
 * With no votes at all, nothing leads and nothing is preselected.
 */
export function leaders<T extends { id: string; yesCount: number }>(
  options: T[],
): { leadIds: string[]; preselect: string | null } {
  const top = Math.max(0, ...options.map((o) => o.yesCount));
  if (top === 0) return { leadIds: [], preselect: null };
  const lead = options.filter((o) => o.yesCount === top).map((o) => o.id);
  return { leadIds: lead, preselect: lead[0] ?? null };
}

/** How full a vote bar is: the option's share of the people who voted, 0 to 1. */
export function voteShare(yesCount: number, votedCount: number): number {
  if (votedCount <= 0) return 0;
  return Math.min(1, Math.max(0, yesCount / votedCount));
}
