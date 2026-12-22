import { getLanguage, t, type Language } from "./i18n-core";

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

type Names = { weekdays: string[]; weekdaysLong: string[]; letters: string[]; months: string[]; monthsLong: string[] };

/** Day and month names per language, Sunday and January first. */
const NAMES: Record<Language, Names> = {
  en: {
    weekdays: ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"],
    weekdaysLong: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    letters: ["S", "M", "T", "W", "T", "F", "S"],
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    monthsLong: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  },
  es: {
    weekdays: ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"],
    weekdaysLong: ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"],
    letters: ["D", "L", "M", "X", "J", "V", "S"],
    months: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"],
    monthsLong: ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"],
  },
  fr: {
    weekdays: ["DIM", "LUN", "MAR", "MER", "JEU", "VEN", "SAM"],
    weekdaysLong: ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"],
    letters: ["D", "L", "M", "M", "J", "V", "S"],
    months: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."],
    monthsLong: ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"],
  },
  nl: {
    weekdays: ["ZO", "MA", "DI", "WO", "DO", "VR", "ZA"],
    weekdaysLong: ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"],
    letters: ["Z", "M", "D", "W", "D", "V", "Z"],
    months: ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"],
    monthsLong: ["Januari", "Februari", "Maart", "April", "Mei", "Juni", "Juli", "Augustus", "September", "Oktober", "November", "December"],
  },
  de: {
    weekdays: ["SO", "MO", "DI", "MI", "DO", "FR", "SA"],
    weekdaysLong: ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"],
    letters: ["S", "M", "D", "M", "D", "F", "S"],
    months: ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."],
    monthsLong: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"],
  },
};
const names = () => NAMES[getLanguage()];

/** Weekday names and their one-letter headings in the app's language, Sunday first. */
export const weekdayNames = () => names().weekdaysLong;
export const weekdayLetters = () => names().letters;
/** Short month names in the app's language, January first. */
export const monthNames = () => names().months;

export const weekdayTag = (key: string) => names().weekdays[parseDay(key).getDay()] ?? "";
/** The small line over a day number on a plan's card: always the weekday, so every card reads the same way. */
export const dayTag = weekdayTag;

/** A month's name inside a sentence: "December", and "diciembre" or "décembre" where months take no capital. */
export function monthInSentence(date: Date = new Date()): string {
  const name = names().monthsLong[date.getMonth()] ?? "";
  // English and German write months with a capital inside a sentence.
  return getLanguage() === "en" || getLanguage() === "de" ? name : name.toLowerCase();
}
export const dayNumber = (key: string) => String(parseDay(key).getDate());
export const monthTitle = (year: number, month: number) => `${names().monthsLong[month] ?? ""} ${year}`;

/** "Sat 20 Dec" in the app's language. */
export function shortDate(key: string): string {
  const d = parseDay(key);
  const weekday = names().weekdays[d.getDay()] ?? "";
  return `${weekday.charAt(0)}${weekday.slice(1).toLowerCase()} ${d.getDate()} ${names().months[d.getMonth()] ?? ""}`;
}

/** "Sat 20 Dec", or "Today" and "Tomorrow" for those days. */
export function dayLabel(key: string, today: Date = new Date()): string {
  if (key === dayKey(today)) return t("Today");
  if (key === dayKey(addDays(today, 1))) return t("Tomorrow");
  return shortDate(key);
}

/** A plan's days: "Mon 28 Dec" for one day, "Mon 28 Dec – Sat 2 Jan" when it runs over several. */
export function rangeLabel(date: string, endDate: string | null, today: Date = new Date()): string {
  return endDate && endDate > date ? `${dayLabel(date, today)} – ${shortDate(endDate)}` : dayLabel(date, today);
}

/** Like dayLabel, but today and tomorrow keep their date: "Today · Sun 20 Dec". */
export function datedDayLabel(key: string, today: Date = new Date()): string {
  const label = dayLabel(key, today);
  const date = shortDate(key);
  return label === date ? date : `${label} · ${date}`;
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
  if (minutes < 1) return t("now");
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
    nextMonthName: names().monthsLong[(today.getMonth() + 1) % 12] ?? "",
  };
}

/** "26 Nov 2026" for a day in the past. */
export function pastDayLabel(key: string): string {
  const d = parseDay(key);
  return `${d.getDate()} ${names().months[d.getMonth()] ?? ""} ${d.getFullYear()}`;
}

/** How long since a friend was last seen, as a short line: "Last seen 5 weeks ago". No day means no plan together yet. */
export function lastSeenLabel(key: string | null, today: Date = new Date()): string {
  if (!key) return t("No plans together yet");
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.max(0, Math.round((start.getTime() - parseDay(key).getTime()) / 86_400_000));
  if (days < 14) return days === 1 ? t("Last seen yesterday") : t("Last seen {n} days ago", { n: days });
  if (days < 60) return t("Last seen {n} weeks ago", { n: Math.floor(days / 7) });
  if (days < 365) return t("Last seen {n} months ago", { n: Math.floor(days / 30) });
  return t("Last seen over a year ago");
}

/** This phone's time zone, such as "America/New_York"; null when the system does not say. */
export function deviceTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}
