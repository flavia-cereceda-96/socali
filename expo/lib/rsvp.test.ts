import { expect, test } from "bun:test";

import { byRsvp, nudgeable, rsvpCounts, RSVP_PAPER } from "./rsvp";

const guest = (id: string, status: string, role = "guest", nudged = false) => ({ status, role, nudged, person: { userId: id } });
const guests = [
  guest("flavia", "confirmed", "organiser"),
  guest("mike", "pending"),
  guest("lenia", "confirmed"),
  guest("claudia", "declined"),
  guest("susi", "pending", "guest", true),
];

test("going, can't go and not answered each have their own colour", () => {
  expect(new Set(Object.values(RSVP_PAPER)).size).toBe(3);
});

test("the counts cover every answer", () => {
  expect(rsvpCounts(guests)).toEqual({ confirmed: 2, declined: 1, pending: 2 });
});

test("the organiser leads, then going, not answered and can't go", () => {
  expect(byRsvp(guests).map((g) => g.person.userId)).toEqual(["flavia", "lenia", "mike", "susi", "claudia"]);
});

test("only guests who have not answered and were not just asked can be nudged", () => {
  expect(nudgeable(guests).map((g) => g.person.userId)).toEqual(["mike"]);
  expect(nudgeable([guest("flavia", "pending", "organiser")])).toEqual([]);
});
