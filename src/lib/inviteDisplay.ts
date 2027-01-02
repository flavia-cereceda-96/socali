/** What the invite page shows about a plan before someone joins: its day and how many are going, never who. */

export type InviteDates = {
  event_date: string | null;
  event_end_date: string | null;
  date_confirmed: boolean | null;
};

/** A stored day (2026-01-31) as that same day on the visitor's calendar, wherever they are. */
function localDay(day: string): Date {
  return new Date(day.slice(0, 10) + "T00:00:00");
}

/** The plan's day, its first and last day when it runs over several, or that the date is still open. */
export function inviteDateLabel(info: InviteDates, locale?: string): string {
  if (!info.event_date || info.date_confirmed === false)
    return "Date to be decided";
  const fmt = (day: string) =>
    localDay(day).toLocaleDateString(locale, {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
  const first = fmt(info.event_date);
  return info.event_end_date && info.event_end_date > info.event_date
    ? `${first} – ${fmt(info.event_end_date)}`
    : first;
}

/** Whether a time belongs next to the date: only once the date is decided. */
export function inviteHasDate(info: InviteDates): boolean {
  return !!info.event_date && info.date_confirmed !== false;
}

/** "4 going": a number only. */
export function goingLabel(count: number | null | undefined): string {
  return `${Math.max(0, count ?? 0)} going`;
}

export type InviteSummary = InviteDates & {
  title: string;
  event_time: string | null;
  location: string | null;
  going_count: number | null;
  inviter_username: string | null;
  inviter_display_name?: string | null;
};

/** Who invited: their name, else their handle, else "Someone". */
export function inviterName(info: {
  inviter_username: string | null;
  inviter_display_name?: string | null;
}): string {
  const name = info.inviter_display_name?.trim();
  if (name) return name;
  return info.inviter_username ? `@${info.inviter_username}` : "Someone";
}

/** The short line on the invite card: "Sat 13 Mar, 19:00", the first and last day of a longer plan, or the open date. */
export function inviteWhenLabel(
  info: InviteDates & { event_time: string | null },
  locale?: string,
): string {
  if (!info.event_date || info.date_confirmed === false)
    return "Date to be decided";
  const fmt = (day: string) =>
    localDay(day)
      .toLocaleDateString(locale, {
        weekday: "short",
        day: "numeric",
        month: "short",
      })
      .replace(",", "");
  const first = fmt(info.event_date);
  if (info.event_end_date && info.event_end_date > info.event_date)
    return `${first} – ${fmt(info.event_end_date)}`;
  return info.event_time ? `${first}, ${info.event_time.slice(0, 5)}` : first;
}

/** What a chat app shows when the link is pasted: who invited, to what, when and where. Never guest names. */
export function inviteShareText(
  info: InviteSummary,
  locale = "en-GB",
): { title: string; description: string } {
  const facts = [
    inviteWhenLabel(info, locale),
    info.location?.trim() || null,
    (info.going_count ?? 0) > 0 ? goingLabel(info.going_count) : null,
  ].filter(Boolean);
  return {
    title: `${inviterName(info)} invited you to ${info.title}`,
    description: `${facts.join(" · ")}. Tap to say if you're in, no account needed.`,
  };
}

/** The name an outside guest typed, tidied; null when it can't be used. */
export function guestName(typed: string): string | null {
  const name = typed.trim().replace(/\s+/g, " ");
  return name.length >= 1 && name.length <= 40 ? name : null;
}

/** A plan's open polls as the invite page gets them: choices and how many said yes, never who. */
export type InvitePollOption = {
  id: string;
  label: string;
  yes: number;
  mine: boolean;
  /** The visitor added this option themselves, from this browser. */
  addedByMe: boolean;
};
export type InviteGuest = {
  name: string;
  status: "confirmed" | "declined" | "pending";
  voted: boolean;
  /** Questions this visitor passed without an answer when they voted; they can still answer them. */
  missing?: ("date" | "time" | "what")[];
};
export type InvitePolls = {
  /** open: the group is voting, nobody can say "going" yet. set: the organiser settled it. null: no such poll. */
  status: "open" | "set" | null;
  /** Visitors may add one day, one time and one idea of their own. */
  guestsCanAdd: boolean;
  /** How many people have voted. A number only. */
  voted: number;
  /** How many answered "None of these", per question. */
  none?: { date: number; time: number; what: number };
  /** How many voters still have a question to vote on. */
  partial?: number;
  /** What this browser's earlier answer looks like now, when it gave one. */
  me: InviteGuest | null;
  /** The deadline day has passed: the counts stay, nobody can vote. */
  closed: boolean;
  /** The last day to vote, as 2027-03-13. */
  deadline: string | null;
  /** False when each person may pick only one idea. */
  whatMulti: boolean;
  dates: InvitePollOption[];
  times: InvitePollOption[];
  ideas: InvitePollOption[];
};

const shortDay = (day: string, locale?: string) =>
  localDay(day)
    .toLocaleDateString(locale, {
      weekday: "short",
      day: "numeric",
      month: "short",
    })
    .replace(",", "");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;
const text = (value: unknown): string | null =>
  typeof value === "string" && value ? value : null;

function options(
  value: unknown,
  label: (row: Record<string, unknown>) => string | null,
): InvitePollOption[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!isRecord(row)) return [];
    const id = text(row["id"]);
    const words = label(row);
    if (!id || !words) return [];
    return [
      {
        id,
        label: words,
        yes: Math.max(0, Number(row["yes"]) || 0),
        mine: row["mine"] === true,
        addedByMe: row["addedByMe"] === true,
      },
    ];
  });
}

/** Reads what the database hands the invite page about a plan's polls; anything unexpected reads as no poll. */
export function readInvitePolls(value: unknown, locale?: string): InvitePolls {
  const data = isRecord(value) ? value : {};
  const me = isRecord(data["me"]) ? data["me"] : null;
  const myName = me ? text(me["name"]) : null;
  const none = isRecord(data["none"]) ? data["none"] : {};
  const count = (value: unknown) => Math.max(0, Number(value) || 0);
  const kinds = (value: unknown) =>
    (["date", "time", "what"] as const).filter((k) => Array.isArray(value) && value.includes(k));
  return {
    none: { date: count(none["date"]), time: count(none["time"]), what: count(none["what"]) },
    partial: count(data["partial"]),
    status:
      data["status"] === "open" || data["status"] === "set"
        ? data["status"]
        : null,
    guestsCanAdd: data["guestsCanAdd"] === true,
    voted: Math.max(0, Number(data["voted"]) || 0),
    me:
      me && myName
        ? {
            name: myName,
            status:
              me["status"] === "confirmed" || me["status"] === "declined"
                ? me["status"]
                : "pending",
            voted: me["voted"] === true,
            missing: kinds(me["missing"]),
          }
        : null,
    closed: data["closed"] === true,
    deadline: text(data["deadline"]),
    whatMulti: data["whatMulti"] !== false,
    dates: options(data["dates"], (row) => {
      const first = text(row["date"]);
      if (!first) return null;
      const last = text(row["endDate"]);
      const days =
        last && last > first
          ? `${shortDay(first, locale)} – ${shortDay(last, locale)}`
          : shortDay(first, locale);
      const start = text(row["startTime"]);
      return start ? `${days}, ${start}` : days;
    }),
    times: options(data["times"], (row) => {
      const start = text(row["startTime"]);
      const end = text(row["endTime"]);
      return start ? (end ? `${start} – ${end}` : start) : null;
    }),
    ideas: options(data["ideas"], (row) => text(row["title"])),
  };
}

/** Whether there is anything to vote on. */
export function hasInvitePoll(polls: InvitePolls | null): polls is InvitePolls {
  return (
    !!polls && polls.dates.length + polls.times.length + polls.ideas.length > 0
  );
}

/** The line about the deadline: when voting ends, or that it has. Nothing when there is no deadline. */
export function voteByLabel(
  polls: InvitePolls,
  locale?: string,
): string | null {
  if (polls.closed) return "Voting has closed";
  return polls.deadline
    ? `Vote by the end of ${shortDay(polls.deadline, locale)}`
    : null;
}

/** The ticks after a tap: several can be ticked, or only one where one idea may be picked. */
export function togglePick(
  picked: string[],
  id: string,
  multi: boolean,
): string[] {
  if (picked.includes(id)) return picked.filter((other) => other !== id);
  return multi ? [...picked, id] : [id];
}

export type InviteQuestionKind = "date" | "time" | "what";
export type InviteQuestion = {
  kind: InviteQuestionKind;
  title: string;
  hint: string;
  /** False where only one option may be picked. */
  multi: boolean;
  /** The most options this question can hold. */
  limit: number;
  addLabel: string;
  options: InvitePollOption[];
};

/** The questions a visitor answers, one per screen, in the order they are asked. */
export function inviteQuestions(polls: InvitePolls): InviteQuestion[] {
  const all: InviteQuestion[] = [
    {
      kind: "date",
      title: "Which days work for you?",
      hint: "Tick every one that works.",
      multi: true,
      limit: 6,
      addLabel: "+ Add a day",
      options: polls.dates,
    },
    {
      kind: "time",
      title: "What time works for you?",
      hint: "Tick every one that works.",
      multi: true,
      limit: 6,
      addLabel: "+ Add a time",
      options: polls.times,
    },
    {
      kind: "what",
      title: "What should we do?",
      hint: polls.whatMulti
        ? "Pick as many as you like."
        : "Pick the one you like best.",
      multi: polls.whatMulti,
      limit: 8,
      addLabel: "+ Add an idea",
      options: polls.ideas,
    },
  ];
  return all.filter((q) => q.options.length > 0);
}

/**
 * Where a plan with a poll stands for someone opening its link: still voting, closed and waiting for the
 * organiser, or set and asking who is going. "none" is a plan without such a poll, which works as before.
 */
export function invitePhase(
  polls: InvitePolls | null,
): "none" | "voting" | "closed" | "set" {
  if (!polls?.status) return "none";
  if (polls.status === "set") return "set";
  return polls.closed ? "closed" : "voting";
}

/** An option the visitor typed on their page; it is saved together with their votes. */
export type NewInviteOption = {
  kind: InviteQuestionKind;
  label: string;
  date?: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  title?: string;
};

/** Whether a visitor can add their own option to a question: allowed, below the limit, and one per question. */
export function canAddInviteOption(
  polls: InvitePolls,
  question: InviteQuestion,
  added: NewInviteOption[],
): boolean {
  return (
    polls.guestsCanAdd &&
    !question.options.some((o) => o.addedByMe) &&
    !added.some((o) => o.kind === question.kind) &&
    question.options.length < question.limit
  );
}

/** Why a typed option can't be used, or null. `today` is the visitor's day as 2027-03-13. */
export function newOptionProblem(
  option: NewInviteOption,
  question: InviteQuestion,
  today: string,
): string | null {
  if (option.kind === "date") {
    if (!option.date) return "Choose a day.";
    if (option.date < today) return "Choose a day that hasn't passed.";
    if (option.endDate && option.endDate < option.date)
      return "The last day is before the first day.";
  }
  if (option.kind === "time" && !option.startTime)
    return "Choose a start time.";
  if (option.kind === "what") {
    const title = (option.title ?? "").trim();
    if (title.length < 1 || title.length > 80)
      return "Type an idea of up to 80 characters.";
  }
  if (
    question.options.some(
      (o) => o.label.trim().toLowerCase() === option.label.trim().toLowerCase(),
    )
  )
    return "That is already an option.";
  return null;
}

/** The label of a typed option, written like the ones already there. */
export function newOptionLabel(
  option: Omit<NewInviteOption, "label">,
  locale?: string,
): string {
  if (option.kind === "date" && option.date)
    return option.endDate && option.endDate > option.date
      ? `${shortDay(option.date, locale)} – ${shortDay(option.endDate, locale)}`
      : shortDay(option.date, locale);
  if (option.kind === "time" && option.startTime)
    return option.endTime
      ? `${option.startTime} – ${option.endTime}`
      : option.startTime;
  return (option.title ?? "").trim();
}

/** A question's options for the results list: the most voted first, ties in the order shown. */
export function byVotes(options: InvitePollOption[]): InvitePollOption[] {
  return options
    .map((option, at) => ({ option, at }))
    .sort((a, b) => b.option.yes - a.option.yes || a.at - b.at)
    .map((x) => x.option);
}

/** "Closes Sun 28 Feb" for the corner of the vote, or null without a deadline. */
export function closesLabel(
  polls: InvitePolls,
  locale?: string,
): string | null {
  return polls.deadline ? `Closes ${shortDay(polls.deadline, locale)}` : null;
}
