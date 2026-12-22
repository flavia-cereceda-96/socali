import { addDays, dayKey, parseDay } from "./dates";
import type { DatePalette } from "./day-colors";
import { HOLIDAY_COUNTRIES, type HolidayCountry } from "./holiday-countries";
import type { Language } from "./i18n-core";

/** Public holidays on Calendar: which country, what each day is called, and the long weekends they make. */

export type Holiday = { date: string; name: string; localName: string };

/**
 * The colour of public holidays in each colour set: a yellow tuned to sit with that set's papers and unlike any
 * of them, with ink lettering. `band` is the lighter stretch that joins the days of a long weekend. The classes
 * are written out in full so the stylesheet includes them.
 */
export const HOLIDAY_PAPERS: Record<DatePalette, { paper: string; band: string }> = {
  classic: { paper: "bg-sun", band: "bg-sun/40" },
  blues: { paper: "bg-sun-cool", band: "bg-sun-cool/50" },
  greens: { paper: "bg-sun-gold", band: "bg-sun-gold/40" },
  greys: { paper: "bg-sun-sand", band: "bg-sun-sand/50" },
};

const byCode = new Map(HOLIDAY_COUNTRIES.map((country) => [country.code, country]));

export const holidayCountry = (code: string | null | undefined): HolidayCountry | undefined =>
  code ? byCode.get(code) : undefined;

/** A country's name in the app's language; nothing for a country the calendar has no holidays for. */
export const countryName = (code: string | null | undefined, language: Language): string =>
  holidayCountry(code)?.[language] ?? "";

/** The country a phone is set to, from a locale such as "es-MX" or "en_GB"; null when it names none we know. */
export function countryForLocale(locale: string | null | undefined): string | null {
  const region = (locale ?? "").split(/[-_]/).find((part, place) => place > 0 && /^[A-Za-z]{2}$/.test(part));
  const code = region?.toUpperCase();
  return code && byCode.has(code) ? code : null;
}

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/**
 * Countries matching what was typed, in any of the app's languages and without minding accents or capitals;
 * names that start with it come first.
 */
export function searchCountries(query: string, language: Language): HolidayCountry[] {
  const typed = fold(query);
  if (!typed) return [];
  const rank = (country: HolidayCountry) => {
    const names = [country[language], country.en, country.es, country.fr, country.nl, country.de].map(fold);
    if (names.some((name) => name.startsWith(typed))) return 0;
    if (names.some((name) => name.includes(typed))) return 1;
    return 2;
  };
  return HOLIDAY_COUNTRIES.map((country) => ({ country, rank: rank(country) }))
    .filter((entry) => entry.rank < 2)
    .sort((a, b) => a.rank - b.rank || a.country[language].localeCompare(b.country[language]))
    .map((entry) => entry.country);
}

/**
 * What a holiday is called on screen: its local name when the app is in the country's own language, and its
 * English name otherwise.
 */
export function holidayName(holiday: Holiday, country: string | null | undefined, language: Language): string {
  return holidayCountry(country)?.language === language ? holiday.localName : holiday.name;
}

/** The holidays on each day, as names joined for display. */
export function holidaysByDay(
  holidays: readonly Holiday[],
  country: string | null | undefined,
  language: Language,
): Map<string, string> {
  const days = new Map<string, string>();
  for (const holiday of holidays) {
    const name = holidayName(holiday, country, language);
    const before = days.get(holiday.date);
    days.set(holiday.date, before ? `${before} · ${name}` : name);
  }
  return days;
}

/**
 * The long weekend a day belongs to: three or more days off in a row, counting Saturdays, Sundays and public
 * holidays. Null for a working day and for an ordinary weekend.
 */
export function longWeekend(day: string, holidays: ReadonlySet<string>): { from: string; to: string; days: number } | null {
  const off = (date: Date) => date.getDay() === 0 || date.getDay() === 6 || holidays.has(dayKey(date));
  const start = parseDay(day);
  if (!off(start)) return null;
  let from = start;
  let to = start;
  while (off(addDays(from, -1))) from = addDays(from, -1);
  while (off(addDays(to, 1))) to = addDays(to, 1);
  const days = Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;
  return days >= 3 ? { from: dayKey(from), to: dayKey(to), days } : null;
}

/** Every day that belongs to a long weekend made by these holidays, to highlight the whole stretch in the month. */
export function longWeekendDays(holidays: ReadonlySet<string>): Set<string> {
  const days = new Set<string>();
  for (const holiday of holidays) {
    const stretch = longWeekend(holiday, holidays);
    if (!stretch) continue;
    for (let day = parseDay(stretch.from); dayKey(day) <= stretch.to; day = addDays(day, 1)) days.add(dayKey(day));
  }
  return days;
}

/**
 * The long weekends that touch the days `from` to `to`, earliest first: what a person has to look forward to.
 * A stretch counts once, however many holidays are in it.
 */
export function longWeekendsBetween(
  holidays: ReadonlySet<string>,
  from: string,
  to: string,
): { from: string; to: string; days: number }[] {
  const found = new Map<string, { from: string; to: string; days: number }>();
  for (const holiday of holidays) {
    const stretch = longWeekend(holiday, holidays);
    if (stretch && stretch.to >= from && stretch.from <= to) found.set(stretch.from, stretch);
  }
  return [...found.values()].sort((a, b) => a.from.localeCompare(b.from));
}

/** What to do with the country picked on this phone and the one saved on the account. */
export function reconcileHolidayCountry({
  chosen,
  account,
}: {
  /** What this phone remembers: a country, "none" for holidays turned off, or null before any pick. */
  chosen: string | null;
  account: string | null;
}): { use: string | null; saveToAccount: boolean } {
  if (chosen === null) return { use: holidayCountry(account)?.code ?? null, saveToAccount: false };
  const use = chosen === "none" ? null : (holidayCountry(chosen)?.code ?? null);
  return { use, saveToAccount: use !== account };
}
