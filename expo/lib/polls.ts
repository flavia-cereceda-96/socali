/** Polls on a plan: the day, the time and what to do. Pure rules the New plan, vote and plan screens share. */

export const MAX_DAY_OPTIONS = 6;
export const MAX_TIME_OPTIONS = 6;
export const MAX_IDEAS = 8;
export const MAX_IDEA_LENGTH = 80;

export type PollPart = "date" | "time" | "what";
export const POLL_PARTS: PollPart[] = ["date", "time", "what"];

export type PollStep = "pick" | "friends" | PollPart | "mine" | "closing";

/**
 * The steps of setting up a poll, in order. With a vote on the day, "who do you want there" comes right after
 * picking the questions, because the calendar that follows shows how many of those friends are free. Once the
 * options are in, the organiser votes first ("mine"), before the closing day.
 */
export function pollSteps(parts: PollPart[]): PollStep[] {
  const chosen = POLL_PARTS.filter((part) => parts.includes(part));
  if (chosen.length === 0) return ["pick", "closing"];
  return ["pick", ...(chosen.includes("date") ? (["friends"] as const) : []), ...chosen, "mine", "closing"];
}

/** A day put to a vote; `last` is set when the option runs over several days, such as a trip. */
export type DayDraft = { first: string; last: string | null };
/** A time put to a vote, as 19:00; `end` is optional. `label` is the quick chip it came from, if any. */
export type TimeDraft = { label: TimeChip | null; start: string; end: string | null };

/** Everything the organiser sets up in the poll steps. It lives on the New plan screen, so closing the steps keeps it. */
export type PollDraft = {
  parts: PollPart[];
  severalDays: boolean;
  days: DayDraft[];
  times: TimeDraft[];
  ideas: string[];
  pickOne: boolean;
  /** The last day to vote, as 2027-03-13; null is no deadline. */
  deadline: string | null;
  remindDayBefore: boolean;
  remindClosingDay: boolean;
  guestsCanAdd: boolean;
  /**
   * The organiser's own vote, kept as the options that do NOT work for them, so every option, also one added
   * later, counts as theirs until they untick it. Days and times by their dates and hours, ideas by their words.
   */
  notMine: { days: string[]; times: string[]; ideas: string[] };
};

export const emptyPoll = (): PollDraft => ({
  parts: [],
  severalDays: false,
  days: [],
  times: [],
  ideas: [],
  pickOne: false,
  deadline: null,
  remindDayBefore: true,
  remindClosingDay: true,
  guestsCanAdd: false,
  notMine: { days: [], times: [], ideas: [] },
});

export type TimeChip = "brunch" | "lunch" | "afternoon" | "evening";
export const TIME_CHIPS: { chip: TimeChip; start: string; end: string }[] = [
  { chip: "brunch", start: "11:00", end: "13:00" },
  { chip: "lunch", start: "13:00", end: "16:00" },
  { chip: "afternoon", start: "15:00", end: "18:00" },
  { chip: "evening", start: "19:00", end: "22:00" },
];

export type PollDraftProblem =
  | "no-parts"
  | "few-days"
  | "few-times"
  | "few-ideas"
  | "same-days"
  | "same-times"
  | "same-ideas"
  | "deadline-past"
  | "deadline-after-first-day"
  | null;

/** 19:05 for a time picked on the phone. */
export const clock = (at: Date) => `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;

/** The ideas as they are sent: trimmed, empty ones dropped. */
export const cleanIdeas = (ideas: string[]) => ideas.map((idea) => idea.trim()).filter(Boolean);

/** What names an option in the organiser's own vote: a day by its dates, a time by its hours, an idea by its words. */
export const dayId = (d: DayDraft) => `${d.first}|${d.last && d.last > d.first ? d.last : d.first}`;
export const timeId = (o: { start: string; end: string | null }) => `${o.start}|${o.end ?? ""}`;
export const ideaId = (idea: string) => idea.trim().toLowerCase();

/** The first day anyone proposed, or null. */
export const firstProposedDay = (draft: Pick<PollDraft, "parts" | "days">): string | null =>
  draft.parts.includes("date") ? (draft.days.map((d) => d.first).sort()[0] ?? null) : null;

/**
 * What stops a poll from being sent, or null. Each question needs two options, or one when friends can add
 * their own. Voting can't close after the first proposed day.
 */
export function pollDraftProblem(draft: PollDraft, today: string): PollDraftProblem {
  if (draft.parts.length === 0) return "no-parts";
  const least = draft.guestsCanAdd ? 1 : 2;
  if (draft.parts.includes("date")) {
    if (draft.days.length < least) return "few-days";
    if (new Set(draft.days.map(dayId)).size !== draft.days.length) return "same-days";
  }
  if (draft.parts.includes("time")) {
    if (draft.times.length < least) return "few-times";
    if (new Set(draft.times.map(timeId)).size !== draft.times.length) return "same-times";
  }
  if (draft.parts.includes("what")) {
    const ideas = cleanIdeas(draft.ideas);
    if (ideas.length < least) return "few-ideas";
    if (new Set(ideas.map((idea) => idea.toLowerCase())).size !== ideas.length) return "same-ideas";
  }
  if (draft.deadline && draft.deadline < today) return "deadline-past";
  const first = firstProposedDay(draft);
  if (draft.deadline && first && draft.deadline > first) return "deadline-after-first-day";
  return null;
}

/** Adds a day option, or takes it away when it is already there. Nothing is added past the limit. */
export function toggleDay(days: DayDraft[], option: DayDraft): DayDraft[] {
  const id = dayId(option);
  if (days.some((d) => dayId(d) === id)) return days.filter((d) => dayId(d) !== id);
  if (days.length >= MAX_DAY_OPTIONS) return days;
  return [...days, option].sort((a, b) => dayId(a).localeCompare(dayId(b)));
}

/** Adds a quick time, or takes it away when it is already there. */
export function toggleTimeChip(times: TimeDraft[], chip: TimeChip): TimeDraft[] {
  if (times.some((o) => o.label === chip)) return times.filter((o) => o.label !== chip);
  const preset = TIME_CHIPS.find((c) => c.chip === chip);
  if (!preset || times.length >= MAX_TIME_OPTIONS) return times;
  return [...times, { label: chip, start: preset.start, end: preset.end }];
}

/**
 * The organiser's own vote: for each question asked, whether each option works for them, in the order the options
 * are sent. Everything works until they untick it. Where friends pick just one idea, so does the organiser: the
 * first idea they have not unticked.
 */
export function ownVote(draft: PollDraft): { days?: boolean[]; times?: boolean[]; ideas?: boolean[] } {
  const out = draft.notMine;
  const ideas = cleanIdeas(draft.ideas).map((idea) => !out.ideas.includes(ideaId(idea)));
  const first = ideas.indexOf(true);
  return {
    ...(draft.parts.includes("date") ? { days: draft.days.map((d) => !out.days.includes(dayId(d))) } : {}),
    ...(draft.parts.includes("time") ? { times: draft.times.map((o) => !out.times.includes(timeId(o))) } : {}),
    ...(draft.parts.includes("what") ? { ideas: draft.pickOne ? ideas.map((_, at) => at === first) : ideas } : {}),
  };
}

/**
 * A tap on one of the organiser's own options: ticks or unticks it. Where just one idea may be picked, a tap on
 * another idea moves the pick there and a tap on the picked one clears it.
 */
export function tickOwn(draft: PollDraft, part: PollPart, id: string): PollDraft {
  const out = draft.notMine;
  const flip = (ids: string[]) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]);
  if (part === "date") return { ...draft, notMine: { ...out, days: flip(out.days) } };
  if (part === "time") return { ...draft, notMine: { ...out, times: flip(out.times) } };
  if (!draft.pickOne) return { ...draft, notMine: { ...out, ideas: flip(out.ideas) } };
  const all = cleanIdeas(draft.ideas).map(ideaId);
  const picked = all[(ownVote(draft).ideas ?? []).indexOf(true)];
  return { ...draft, notMine: { ...out, ideas: picked === id ? all : all.filter((other) => other !== id) } };
}

const places = (ticks: boolean[]) => ticks.flatMap((on, at) => (on ? [at] : []));

/** What the poll sends to the server with the new plan, the organiser's own vote included. */
export function pollPayload(draft: PollDraft) {
  const mine = ownVote(draft);
  return {
    ...(draft.parts.includes("date")
      ? { dates: draft.days.map((d) => ({ date: d.first, ...(d.last && d.last > d.first ? { endDate: d.last } : {}) })) }
      : {}),
    ...(draft.parts.includes("time")
      ? { times: draft.times.map((o) => ({ time: o.start, ...(o.end ? { endTime: o.end } : {}) })) }
      : {}),
    ...(draft.parts.includes("what") ? { ideas: cleanIdeas(draft.ideas), ideasPickOne: draft.pickOne } : {}),
    ...(draft.deadline ? { deadline: draft.deadline } : {}),
    guestsCanAdd: draft.guestsCanAdd,
    remindDayBefore: draft.remindDayBefore,
    remindClosingDay: draft.remindClosingDay,
    myVotes: {
      ...(mine.days ? { dates: places(mine.days) } : {}),
      ...(mine.times ? { times: places(mine.times) } : {}),
      ...(mine.ideas ? { ideas: places(mine.ideas) } : {}),
    },
  };
}

/** How many options the poll carries over all its questions. */
export const optionCount = (draft: PollDraft) =>
  (draft.parts.includes("date") ? draft.days.length : 0) +
  (draft.parts.includes("time") ? draft.times.length : 0) +
  (draft.parts.includes("what") ? cleanIdeas(draft.ideas).length : 0);

export type FreeLevel = "most" | "half" | "few";

/** Green for most friends free, yellow for around half or more, peach for fewer. */
export function freeLevel(free: number, total: number): FreeLevel {
  if (total <= 0) return "most";
  const share = free / total;
  return share >= 0.8 ? "most" : share >= 0.5 ? "half" : "few";
}

/** The legend under the calendar, as the counts each colour stands for: "6–7", "4–5", "3 or fewer". */
export function freeLegend(total: number): { most: [number, number]; half: [number, number] | null; few: number | null } {
  const most = Math.ceil(total * 0.8);
  const half = Math.ceil(total * 0.5);
  return {
    most: [Math.min(most, total), total],
    half: half < most ? [half, most - 1] : null,
    few: half > 0 ? half - 1 : null,
  };
}

/** Whether the "day before" reminder still makes sense: not when voting closes today or tomorrow. */
export function dayBeforeReminderPossible(deadline: string | null, today: string, tomorrow: string): boolean {
  return !!deadline && deadline > tomorrow && deadline !== today;
}

type Counted = { id: string; yesCount: number };

/**
 * The options with the most votes and the one to preselect: the first of them in the order shown (the earliest).
 * With no votes at all, nothing leads and nothing is preselected.
 */
export function leaders(options: Counted[]): { leadIds: string[]; preselect: string | null } {
  const top = Math.max(0, ...options.map((o) => o.yesCount));
  if (top === 0) return { leadIds: [], preselect: null };
  const lead = options.filter((o) => o.yesCount === top).map((o) => o.id);
  return { leadIds: lead, preselect: lead[0] ?? null };
}

export type Ballot = { dateIds: string[]; timeIds: string[]; ideaIds: string[] };
export type WinnerPick = { dateId?: string | null; timeId?: string | null; ideaId?: string | null };

/** For how many of the people who voted the whole chosen combination works. */
export function worksFor(ballots: Ballot[], pick: WinnerPick): number {
  return ballots.filter(
    (b) =>
      (!pick.dateId || b.dateIds.includes(pick.dateId)) &&
      (!pick.timeId || b.timeIds.includes(pick.timeId)) &&
      (!pick.ideaId || b.ideaIds.includes(pick.ideaId)),
  ).length;
}

/** How full a vote bar is: the option's share of the people who voted, 0 to 1. */
export function voteShare(yesCount: number, votedCount: number): number {
  if (votedCount <= 0) return 0;
  return Math.min(1, Math.max(0, yesCount / votedCount));
}

/** One question's answer while voting: the ticked options, or "none of these". */
export type Answer = { ids: string[]; none: boolean };

/** A tap on an option: ticks or unticks it and clears "None of these". With "just one", it replaces the pick. */
export function tickOption(answer: Answer, id: string, pickOne = false): Answer {
  const on = answer.ids.includes(id);
  if (pickOne) return { ids: on ? [] : [id], none: false };
  return { ids: on ? answer.ids.filter((other) => other !== id) : [...answer.ids, id], none: false };
}

/** A tap on "None of these": clears the ticks of that question; a second tap takes it back. */
export const tickNone = (answer: Answer): Answer => ({ ids: [], none: !answer.none });

/**
 * The questions the person answered: the ones with a tick, or with "None of these". A question passed with
 * "Next" and nothing chosen is not answered, and stays open for them until voting closes.
 */
export const answeredQuestions = <Q extends string>(questions: readonly Q[], answers: Record<Q, Answer>): Q[] =>
  questions.filter((q) => answers[q].ids.length > 0 || answers[q].none);

type OwnPlan = { id: string; title: string; date: string | null; endDate: string | null; time: string | null; endTime: string | null };

/** The caller's own plan that makes them busy on any of these days, or null when they're free. */
export function busyOn<P extends OwnPlan>(days: string[], plans: P[], exceptPlanId: string): P | null {
  return (
    plans.find((p) => {
      if (p.id === exceptPlanId || !p.date) return false;
      const last = p.endDate && p.endDate > p.date ? p.endDate : p.date;
      return days.some((day) => day >= p.date! && day <= last);
    }) ?? null
  );
}

type Votable = { id: string; myVote: string | null; yesCount: number };

/**
 * Plans without the two-phase poll: the choices after a tap on one of them, before the server answers. A tap
 * flips the person's yes; where only one may be picked, a new yes takes away their yes on the others.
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

export type Question = "day" | "time" | "idea";

/** The questions of a poll this version knows, in the order they are asked. A newer server may name others. */
export const knownQuestions = (questions: readonly string[] | undefined): Question[] =>
  (["day", "time", "idea"] as const).filter((q) => (questions ?? []).includes(q));
