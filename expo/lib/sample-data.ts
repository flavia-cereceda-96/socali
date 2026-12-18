import { useGlobalSearchParams } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";

import type { GetMeOutput, ListMemoriesOutput, ListPlansOutput } from "./api.gen";
import { addDays, dayKey } from "./dates";

/**
 * Sample-data mode, for store screenshots: a link with `lovable-sample-data=1` turns it on and
 * `lovable-sample-data=0` turns it off. While on, Home shows the made-up records below in place of the signed-in
 * account. Held in memory only, so restarting the app turns it off; nothing is written anywhere.
 */
let on = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (on === next) return;
  on = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** True while sample-data mode is on; also reads the link that switches it. */
export function useSampleData(): boolean {
  const param = useGlobalSearchParams()["lovable-sample-data"];
  const stored = useSyncExternalStore(subscribe, () => on, () => false);
  useEffect(() => {
    if (param === "1") set(true);
    else if (param === "0") set(false);
  }, [param]);
  if (param === "1") return true;
  if (param === "0") return false;
  return stored;
}

type Person = ListPlansOutput["plans"][number]["going"][number];

const person = (id: string, name: string, username: string): Person => ({
  userId: `sample-${id}`,
  name,
  username,
  avatarUrl: null,
});

const MAYA = person("maya", "Maya Lindqvist", "maya");
const THEO = person("theo", "Theo Marchetti", "theo");
const PRIYA = person("priya", "Priya Raman", "priya");
const JONAS = person("jonas", "Jonas Okafor", "jonas");
const ELISE = person("elise", "Elise Fontaine", "elise");
const NOAH = person("noah", "Noah Castellan", "noah");

/** What Home shows in sample-data mode. Days are counted from `now` so the screen always looks current. */
export function sampleHome(now: Date = new Date()): {
  me: GetMeOutput;
  plans: ListPlansOutput["plans"];
  memories: ListMemoriesOutput["memories"];
  earlier: ListPlansOutput["plans"];
} {
  // Kept inside one month where possible, so "Coming up this month" has plans under it.
  const lastOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const left = lastOfMonth - now.getDate();
  const inDays = (days: number) => dayKey(addDays(now, Math.min(days, Math.max(left, 0))));
  const nextMonth = (day: number) => dayKey(new Date(now.getFullYear(), now.getMonth() + 1, day));

  const plan = (
    id: string,
    title: string,
    date: string,
    time: string,
    location: string,
    going: Person[],
    extra: Partial<ListPlansOutput["plans"][number]> = {},
  ): ListPlansOutput["plans"][number] => ({
    id: `sample-${id}`,
    title,
    emoji: "",
    date,
    endDate: null,
    time,
    endTime: null,
    location,
    dateConfirmed: true,
    isMine: false,
    myStatus: "confirmed",
    going,
    goingCount: going.length,
    ...extra,
  });

  // Earlier this month and today: only the calendar shows these, Home starts from the next plan.
  const thisMonth = (day: number) => dayKey(new Date(now.getFullYear(), now.getMonth(), Math.min(day, lastOfMonth)));
  const today = dayKey(now);
  const earlier = [
    plan("ramen", "Ramen lunch", today, "12:30", "15 Juniper Street", [MAYA, PRIYA], { isMine: true }),
    plan("games", "Board game night", today, "19:30", "Elise's place", [MAYA, ELISE, THEO, NOAH, JONAS]),
    plan("run", "Morning run club", thisMonth(3), "07:30", "Rosewood Park", [MAYA, JONAS]),
    plan("gig", "Gig night", thisMonth(8), "21:00", "33 Lantern Street", [MAYA, THEO, NOAH]),
    plan("bake", "Cookie bake-off", thisMonth(12), "14:00", "7 Orchard Row", [MAYA, PRIYA, ELISE]),
  ].filter((p, i) => i < 2 || (p.date ?? "") < today);

  return {
    earlier,
    me: {
      me: MAYA,
      displayName: "Maya",
      email: "maya@example.com",
      bio: "Always up for brunch.",
      inviteTo: null,
      weekStartsOnSunday: false,
      emailNotifications: true,
      friendCount: 18,
      pendingFriendRequests: 0,
      unreadActivity: 2,
    },
    plans: [
      plan("brunch", "Sunday brunch at the canal", inDays(2), "11:00", "12 Canal Street", [MAYA, THEO, PRIYA, JONAS, ELISE], {
        isMine: true,
      }),
      plan("film", "Outdoor film night", inDays(4), "20:30", "Rosewood Park", [THEO, NOAH, PRIYA], { myStatus: "pending" }),
      plan("climb", "Climbing after work", inDays(5), "18:30", "48 Foundry Lane", [MAYA, JONAS, NOAH]),
      plan("supper", "Supper club: dumplings", inDays(8), "19:00", "7 Orchard Row", [MAYA, PRIYA, ELISE, THEO], { isMine: true }),
      plan("market", "Winter market wander", inDays(11), "15:00", "Harbour Square", [MAYA, ELISE, JONAS, NOAH, THEO, PRIYA]),
      plan("hike", "New Year's morning hike", nextMonth(1), "09:00", "Miller's Ridge trailhead", [MAYA, THEO, JONAS]),
      plan("quiz", "Pub quiz rematch", nextMonth(9), "19:30", "21 Lantern Street", [MAYA, NOAH, ELISE, PRIYA]),
    ],
    memories: [],
  };
}

/** What Calendar shows in sample-data mode for the days `from` to `to`. */
export function sampleCalendar(from: string, to: string, now: Date = new Date()) {
  const { me, plans, earlier } = sampleHome(now);
  return {
    weekStartsOnSunday: me.weekStartsOnSunday,
    plans: [...earlier, ...plans].filter((p) => p.date !== null && p.date >= from && p.date <= to),
  };
}
