/** Polls on a plan: the day, the time and what to do. Pure rules the New plan and plan screens share. */

export const MAX_DAY_OPTIONS = 6;
export const MAX_TIME_OPTIONS = 6;
export const MAX_IDEAS = 8;

export type PollPart = "date" | "time" | "what";

/** A day put to a vote; `last` is set when the option runs over several days, such as a trip. */
export type DayDraft = { first: string; last: string | null };

export type PollDraft = {
  days?: DayDraft[];
  /** Times as 19:00. */
  times?: string[];
  ideas?: string[];
  /** The last day to vote, as 2027-03-13. */
  deadline?: string | null;
};

export type PollDraftProblem =
  | "last-before-first"
  | "same-days"
  | "same-times"
  | "few-ideas"
  | "same-ideas"
  | "deadline-past"
  | null;

/** 19:05 for a time picked on the phone. */
export const clock = (at: Date) => `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;

/** What stops a poll from being sent, or null. Ideas left empty are ignored; two are needed. */
export function pollDraftProblem(draft: PollDraft, today: string): PollDraftProblem {
  const days = draft.days ?? [];
  if (days.some((d) => d.last !== null && d.last <= d.first)) return "last-before-first";
  const dayKeys = days.map((d) => `${d.first}|${d.last ?? d.first}`);
  if (new Set(dayKeys).size !== dayKeys.length) return "same-days";
  if (draft.times && new Set(draft.times).size !== draft.times.length) return "same-times";
  if (draft.ideas) {
    const ideas = cleanIdeas(draft.ideas);
    if (ideas.length < 2) return "few-ideas";
    if (new Set(ideas.map((idea) => idea.toLowerCase())).size !== ideas.length) return "same-ideas";
  }
  if (draft.deadline && draft.deadline < today) return "deadline-past";
  return null;
}

/** The ideas as they are sent: trimmed, empty ones dropped. */
export const cleanIdeas = (ideas: string[]) => ideas.map((idea) => idea.trim()).filter(Boolean);

type Votable = { id: string; myVote: string | null; yesCount: number };

/**
 * The choices after a tap on one of them, before the server answers: a tap flips the person's yes. Where only one
 * may be picked, a new yes takes away their yes on the others.
 */
export function withVote<T extends Votable>(options: T[], id: string, pickOne = false): T[] {
  const tapped = options.find((o) => o.id === id);
  if (!tapped) return options;
  const turningOn = tapped.myVote !== "yes";
  return options.map((o) => {
    if (o.id === id) {
      return { ...o, myVote: turningOn ? "yes" : null, yesCount: Math.max(0, o.yesCount + (turningOn ? 1 : -1)) } as T;
    }
    if (pickOne && turningOn && o.myVote === "yes") return { ...o, myVote: null, yesCount: Math.max(0, o.yesCount - 1) } as T;
    return o;
  });
}
