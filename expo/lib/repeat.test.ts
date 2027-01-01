import { expect, test } from "bun:test";

import { emptyVote, repeatSentence, setCloses, setOpens, soonestPerSeries, votePayload } from "./repeat";

test("a repeat is named in a sentence; anything else has none", () => {
  expect(repeatSentence("weekly")).toBe("Repeats every week");
  expect(repeatSentence("biweekly")).toBe("Repeats every 2 weeks");
  expect(repeatSentence(null)).toBeNull();
  expect(repeatSentence("__unknown__")).toBeNull();
});

test("only the soonest date of each repeating plan is kept; other plans all stay", () => {
  const plans = [
    { id: "a1", seriesId: "a" },
    { id: "one", seriesId: null },
    { id: "a2", seriesId: "a" },
    { id: "b1", seriesId: "b" },
    { id: "two" },
    { id: "b2", seriesId: "b" },
  ];
  expect(soonestPerSeries(plans).map((p) => p.id)).toEqual(["a1", "one", "b1", "two"]);
});

test("the vote before each date opens 7 days and closes 2 days before by default", () => {
  expect(votePayload({ ...emptyVote(), on: true }, true)).toEqual({ day: true, time: false, what: true, opensDaysBefore: 7, closesDaysBefore: 2 });
});

test("nothing is sent while the vote is off or asks nothing", () => {
  expect(votePayload(emptyVote(), true)).toBeUndefined();
  expect(votePayload({ ...emptyVote(), on: true, day: false, what: false }, true)).toBeUndefined();
});

test("the time is only asked on a plan that has one", () => {
  const draft = { ...emptyVote(), on: true, day: false, what: false, time: true };
  expect(votePayload(draft, true)?.time).toBe(true);
  expect(votePayload(draft, false)).toBeUndefined();
});

test("voting always closes after it opens", () => {
  expect(setOpens(emptyVote(), 2)).toMatchObject({ opens: 2, closes: 1 });
  expect(setOpens(emptyVote(), 1)).toMatchObject({ opens: 1, closes: 0 });
  expect(setOpens(emptyVote(), 99).opens).toBe(30);
  expect(setCloses(emptyVote(), 9)).toMatchObject({ opens: 7, closes: 6 });
  expect(setCloses(emptyVote(), -3).closes).toBe(0);
});
