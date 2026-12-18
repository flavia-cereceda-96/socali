import { expect, test } from "bun:test";

import { searchInvitees } from "./invite-search";

const friends = [
  { userId: "1", name: "Theo Marchetti", username: "theo" },
  { userId: "2", name: "Priya Raman", username: "pri" },
  { userId: "3", name: "Élise Fontaine", username: "elise_f" },
  { userId: "4", name: "Matheo Ruiz", username: "mruiz" },
];
const groups = [
  { id: "g1", name: "Brunch club" },
  { id: "g2", name: "Climbing crew" },
];

test("an empty search offers every friend and group", () => {
  expect(searchInvitees("  ", friends, groups)).toEqual({ friends, groups });
});

test("search finds friends and groups together", () => {
  const found = searchInvitees("c", friends, groups);
  expect(found.groups.map((g) => g.name)).toEqual(["Climbing crew", "Brunch club"]);
  // "Marchetti" only contains the letter, so it still shows, after closer matches.
  expect(found.friends.map((f) => f.userId)).toEqual(["1"]);
});

test("search matches names, later words and @usernames, ignoring case and accents", () => {
  expect(searchInvitees("RAM", friends, groups).friends.map((f) => f.userId)).toEqual(["2"]);
  expect(searchInvitees("@elise", friends, groups).friends.map((f) => f.userId)).toEqual(["3"]);
  expect(searchInvitees("mruiz", friends, groups).friends.map((f) => f.userId)).toEqual(["4"]);
});

test("names that start with the search come before names that only contain it", () => {
  expect(searchInvitees("theo", friends, groups).friends.map((f) => f.userId)).toEqual(["1", "4"]);
});

test("a search nobody matches finds nothing", () => {
  expect(searchInvitees("zzz", friends, groups)).toEqual({ friends: [], groups: [] });
});
