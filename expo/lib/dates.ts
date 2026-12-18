/** A local calendar day as YYYY-MM-DD, the form plans carry. */
export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** The local date for a YYYY-MM-DD day, at midnight. */
export function parseDay(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const weekdayTag = (key: string) => WEEKDAYS[parseDay(key).getDay()] ?? "";
/** The small line over a day number: the weekday within the coming week, the month beyond it. */
export function dayTag(key: string, today: Date = new Date()): string {
  const d = parseDay(key);
  const soon = key >= dayKey(today) && key < dayKey(addDays(today, 7));
  return soon ? (WEEKDAYS[d.getDay()] ?? "") : (MONTHS[d.getMonth()] ?? "").toUpperCase();
}
export const dayNumber = (key: string) => String(parseDay(key).getDate());
export const monthTitle = (year: number, month: number) => `${MONTHS_LONG[month] ?? ""} ${year}`;

/** "Sat 20 Dec", or "Today" and "Tomorrow" for those days. */
export function dayLabel(key: string, today: Date = new Date()): string {
  if (key === dayKey(today)) return "Today";
  if (key === dayKey(addDays(today, 1))) return "Tomorrow";
  const d = parseDay(key);
  const weekday = WEEKDAYS[d.getDay()] ?? "";
  return `${weekday.charAt(0)}${weekday.slice(1).toLowerCase()} ${d.getDate()} ${MONTHS[d.getMonth()] ?? ""}`;
}

/** "16:30" as the device writes a time of day. */
export function timeLabel(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(2000, 0, 1, h ?? 0, m ?? 0).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/** Every day a plan covers, as day keys. */
export function planDays(date: string | null, endDate: string | null): string[] {
  if (!date) return [];
  if (!endDate || endDate <= date) return [date];
  const days: string[] = [];
  // Capped so a mistyped end date cannot stall the screen.
  for (let d = parseDay(date), i = 0; dayKey(d) <= endDate && i < 60; d = addDays(d, 1), i++) days.push(dayKey(d));
  return days;
}

/** How long ago a moment was, in a few characters: "now", "5m", "3h", "2d". */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

/**
 * Splits dated plans, soonest first, into this calendar month and the one after it. Plans further out are left
 * out; one that began earlier and is still running counts as this month.
 */
export function splitByMonth<T extends { date: string | null }>(
  plans: T[],
  today: Date = new Date(),
): { thisMonth: T[]; nextMonth: T[]; nextMonthName: string } {
  const startOfNext = dayKey(new Date(today.getFullYear(), today.getMonth() + 1, 1));
  const startOfAfter = dayKey(new Date(today.getFullYear(), today.getMonth() + 2, 1));
  return {
    thisMonth: plans.filter((p) => p.date !== null && p.date < startOfNext),
    nextMonth: plans.filter((p) => p.date !== null && p.date >= startOfNext && p.date < startOfAfter),
    nextMonthName: MONTHS_LONG[(today.getMonth() + 1) % 12] ?? "",
  };
}

/** "26 Nov 2026" for a day in the past. */
export function pastDayLabel(key: string): string {
  const d = parseDay(key);
  return `${d.getDate()} ${MONTHS[d.getMonth()] ?? ""} ${d.getFullYear()}`;
}

/** How long since a friend was last seen, as a short line: "Last seen 5 weeks ago". No day means no plan together yet. */
export function lastSeenLabel(key: string | null, today: Date = new Date()): string {
  if (!key) return "No plans together yet";
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.max(0, Math.round((start.getTime() - parseDay(key).getTime()) / 86_400_000));
  if (days < 14) return days === 1 ? "Last seen yesterday" : `Last seen ${days} days ago`;
  if (days < 60) return `Last seen ${Math.floor(days / 7)} weeks ago`;
  if (days < 365) return `Last seen ${Math.floor(days / 30)} months ago`;
  return "Last seen over a year ago";
}
