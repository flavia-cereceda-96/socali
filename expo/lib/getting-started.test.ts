import { expect, test } from "bun:test";

import { showStart, startSteps } from "./getting-started";

const fresh = { hasPhoto: false, friendCount: 0, sentFriendRequests: 0, plansMade: 0, seenLongWeekends: false };

test("a new account has four steps to do: a photo, friends, a first plan and a look at its long weekends", () => {
  expect(startSteps(fresh)).toEqual([
    { id: "photo", done: false },
    { id: "friends", done: false },
    { id: "plan", done: false },
    { id: "holidays", done: false },
  ]);
});

test("each step ticks off from what the account already has", () => {
  expect(startSteps({ ...fresh, hasPhoto: true })[0]?.done).toBe(true);
  expect(startSteps({ ...fresh, friendCount: 1 })[1]?.done).toBe(true);
  expect(startSteps({ ...fresh, plansMade: 1 })[2]?.done).toBe(true);
  expect(startSteps({ ...fresh, seenLongWeekends: true })[3]?.done).toBe(true);
});

test("sending a friend request counts as finding friends before anyone accepts", () => {
  expect(startSteps({ ...fresh, sentFriendRequests: 1 })[1]?.done).toBe(true);
});

test("the steps show until all are done or the person hides them", () => {
  expect(showStart(startSteps(fresh), false)).toBe(true);
  expect(showStart(startSteps({ ...fresh, hasPhoto: true }), false)).toBe(true);
  expect(showStart(startSteps(fresh), true)).toBe(false);
  expect(showStart(startSteps({ hasPhoto: true, friendCount: 2, sentFriendRequests: 0, plansMade: 1, seenLongWeekends: true }), false)).toBe(false);
});
