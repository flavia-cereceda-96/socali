import { describe, expect, it } from "vitest";

import { nationalHolidays } from "./holidays";

describe("nationalHolidays", () => {
  it("keeps country-wide public holidays and leaves out regional ones", () => {
    const source = [
      { date: "2027-03-01", localName: "Día de Andalucía", name: "Day of Andalucía", global: false, counties: ["ES-AN"], types: ["Public"] },
      { date: "2027-01-06", localName: "Día de Reyes", name: "Epiphany", global: true, counties: null, types: ["Public"] },
      { date: "2027-01-01", localName: "Año Nuevo", name: "New Year's Day", global: true, counties: null, types: ["Public"] },
    ];
    expect(nationalHolidays(source)).toEqual([
      { date: "2027-01-01", name: "New Year's Day", localName: "Año Nuevo" },
      { date: "2027-01-06", name: "Epiphany", localName: "Día de Reyes" },
    ]);
  });

  it("leaves out observances that are not days off, and repeats", () => {
    const source = [
      { date: "2027-02-14", localName: "Valentine's Day", name: "Valentine's Day", global: true, types: ["Observance"] },
      { date: "2027-07-04", localName: "Independence Day", name: "Independence Day", global: true, types: ["Public"] },
      { date: "2027-07-04", localName: "Independence Day", name: "Independence Day", global: true, types: ["Public"] },
    ];
    expect(nationalHolidays(source)).toEqual([{ date: "2027-07-04", name: "Independence Day", localName: "Independence Day" }]);
  });

  it("answers nothing for an answer it cannot read", () => {
    expect(nationalHolidays({ status: 404 })).toEqual([]);
    expect(nationalHolidays([{ date: "soon", name: "Party" }])).toEqual([]);
  });
});
