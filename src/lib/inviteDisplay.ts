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
};
export type InvitePolls = {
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
      },
    ];
  });
}

/** Reads what the database hands the invite page about a plan's polls; anything unexpected reads as no poll. */
export function readInvitePolls(value: unknown, locale?: string): InvitePolls {
  const data = isRecord(value) ? value : {};
  return {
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
