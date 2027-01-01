import { expect, test } from "bun:test";

import { pollShareWords } from "./poll-share";

test("the copied line asks for a vote, says no app is needed and names the closing day", () => {
  const words = pollShareWords("Summer trip", "2027-03-13");
  expect(words).toBe(
    "Help pick Summer trip! 🗳️ Tap the link and tick what works for you. No app needed. Voting closes Sat 13 Mar.",
  );
});

test("a poll without a closing day leaves the closing day out", () => {
  expect(pollShareWords("Summer trip", null)).toBe(
    "Help pick Summer trip! 🗳️ Tap the link and tick what works for you. No app needed.",
  );
});
