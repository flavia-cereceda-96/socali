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
