import { z } from "zod/v4";

/** A two-letter country, such as "ES". */
export const CountryCode = z.string().regex(/^[A-Z]{2}$/);

export const Holiday = z.object({
  date: z.iso.date(),
  /** The holiday's name in English. */
  name: z.string(),
  /** Its name in the country's own language. */
  localName: z.string(),
});
export type Holiday = z.infer<typeof Holiday>;

const SourceRow = z.object({
  date: z.iso.date(),
  name: z.string().min(1),
  localName: z.string().nullish(),
  global: z.boolean().nullish(),
  types: z.array(z.string()).nullish(),
});

/**
 * The country-wide public holidays in what the holiday source answered: days off in one region only, and
 * observances that are not days off, are left out. Sorted by day, each day and name once.
 */
export function nationalHolidays(source: unknown): Holiday[] {
  if (!Array.isArray(source)) return [];
  const seen = new Set<string>();
  const holidays: Holiday[] = [];
  for (const entry of source) {
    const row = SourceRow.safeParse(entry);
    if (!row.success) continue;
    const { date, name, localName, global, types } = row.data;
    if (global === false) continue;
    if (types && !types.includes("Public")) continue;
    const key = `${date}|${name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    holidays.push({ date, name, localName: localName || name });
  }
  return holidays.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}
