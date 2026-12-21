import { expect, test } from "bun:test";

import { longWeekendDays, longWeekendsBetween } from "./holidays";
import { countryForLocale, countryName, holidayName, holidaysByDay, longWeekend, reconcileHolidayCountry, searchCountries } from "./holidays";

test("the phone's own country is suggested when the calendar has holidays for it", () => {
  expect(countryForLocale("es-ES")).toBe("ES");
  expect(countryForLocale("en_GB")).toBe("GB");
  expect(countryForLocale("zh-Hans-CN")).toBe("CN");
  expect(countryForLocale("en")).toBeNull();
  expect(countryForLocale(null)).toBeNull();
});

test("countries are named in the app's language and found in any of them, accents or not", () => {
  expect(countryName("NL", "es")).toBe("Países Bajos");
  expect(countryName("ZZ", "en")).toBe("");
  expect(searchCountries("espa", "en").map((c) => c.code)).toContain("ES");
  expect(searchCountries("PAISES", "fr")[0]?.code).toBe("NL");
  expect(searchCountries("united", "en").map((c) => c.code)).toEqual(expect.arrayContaining(["GB", "US"]));
  expect(searchCountries("  ", "en")).toEqual([]);
});

test("a holiday keeps its local name when the app is in that country's language, else its English name", () => {
  const kings = { date: "2027-01-06", name: "Epiphany", localName: "Día de Reyes" };
  expect(holidayName(kings, "ES", "es")).toBe("Día de Reyes");
  expect(holidayName(kings, "ES", "en")).toBe("Epiphany");
  expect(holidayName(kings, "ES", "fr")).toBe("Epiphany");
  expect(holidaysByDay([kings, { ...kings, name: "Three Kings" }], "ES", "en").get("2027-01-06")).toBe("Epiphany · Three Kings");
});

test("a holiday beside a weekend makes a long weekend; an ordinary weekend does not", () => {
  // Friday 25 December 2026 is a holiday: Friday to Sunday.
  const christmas = new Set(["2026-12-25"]);
  expect(longWeekend("2026-12-25", christmas)).toEqual({ from: "2026-12-25", to: "2026-12-27", days: 3 });
  expect(longWeekend("2026-12-27", christmas)).toEqual({ from: "2026-12-25", to: "2026-12-27", days: 3 });
  // Monday and Tuesday off after a weekend: four days.
  expect(longWeekend("2027-03-29", new Set(["2027-03-29", "2027-03-30"]))).toEqual({ from: "2027-03-27", to: "2027-03-30", days: 4 });
  expect(longWeekend("2026-12-19", christmas)).toBeNull();
  // A working day, and a holiday in the middle of the week, are not long weekends.
  expect(longWeekend("2026-12-24", christmas)).toBeNull();
  expect(longWeekend("2027-01-06", new Set(["2027-01-06"]))).toBeNull();
});

test("every day of a long weekend is highlighted, and a mid-week holiday highlights nothing more", () => {
  expect([...longWeekendDays(new Set(["2026-12-25", "2027-01-06"]))].sort()).toEqual(["2026-12-25", "2026-12-26", "2026-12-27"]);
});

test("the country picked on this phone wins and is saved to the account; no pick follows the account", () => {
  expect(reconcileHolidayCountry({ chosen: "ES", account: null })).toEqual({ use: "ES", saveToAccount: true });
  expect(reconcileHolidayCountry({ chosen: "ES", account: "ES" })).toEqual({ use: "ES", saveToAccount: false });
  expect(reconcileHolidayCountry({ chosen: "none", account: "FR" })).toEqual({ use: null, saveToAccount: true });
  expect(reconcileHolidayCountry({ chosen: null, account: "FR" })).toEqual({ use: "FR", saveToAccount: false });
  expect(reconcileHolidayCountry({ chosen: null, account: null })).toEqual({ use: null, saveToAccount: false });
});

test("long weekends ahead are counted once each, and only inside the period", () => {
  // Christmas Day and the day after make one long weekend; a Wednesday holiday makes none.
  const holidays = new Set(["2026-12-25", "2026-12-26", "2027-01-06", "2027-03-29", "2027-12-24"]);
  expect(longWeekendsBetween(holidays, "2026-12-21", "2027-12-20")).toEqual([
    { from: "2026-12-25", to: "2026-12-27", days: 3 },
    { from: "2027-03-27", to: "2027-03-29", days: 3 },
  ]);
  // One that is already underway still counts; one that is over does not.
  expect(longWeekendsBetween(holidays, "2026-12-26", "2027-01-31")).toHaveLength(1);
  expect(longWeekendsBetween(holidays, "2026-12-28", "2027-01-31")).toHaveLength(0);
});
