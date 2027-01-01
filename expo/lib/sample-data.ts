import { Asset } from "expo-asset";
import { useGlobalSearchParams } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";

import type {
  GetGroupOutput,
  GetMeOutput,
  GetMyPlanHistoryOutput,
  GetPlanOutput,
  ListFriendBusyDaysOutput,
  ListHolidaysOutput,
  ListFriendsOutput,
  ListFriendsToCatchUpOutput,
  ListGroupsOutput,
  ListMemoriesOutput,
  ListPlanCommentsOutput,
  ListPlanPhotosOutput,
  ListPlansOutput,
} from "./api.gen";
import { addDays, dayKey, parseDay } from "./dates";

/**
 * Sample-data mode, for store screenshots: a link with `lovable-sample-data=1` turns it on and
 * `lovable-sample-data=0` turns it off. While on, screens show the made-up people and plans below in place of the
 * signed-in account. Held in memory only, so restarting the app turns it off; nothing is written anywhere.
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

type Plan = ListPlansOutput["plans"][number];
type Person = Plan["going"][number];

// Generated pictures of invented people and outings; none shows a real person.
const picture = (file: number) => Asset.fromModule(file).uri;

const person = (id: string, name: string, username: string, photo: number): Person => ({
  userId: `sample-${id}`,
  name,
  username,
  avatarUrl: picture(photo),
});

const MAYA = person("maya", "Maya Lindqvist", "maya", require("../assets/sample/maya.jpg"));
const THEO = person("theo", "Theo Marchetti", "theo", require("../assets/sample/theo.jpg"));
const PRIYA = person("priya", "Priya Raman", "priya", require("../assets/sample/priya.jpg"));
const JONAS = person("jonas", "Jonas Okafor", "jonas", require("../assets/sample/jonas.jpg"));
const ELISE = person("elise", "Elise Fontaine", "elise", require("../assets/sample/elise.jpg"));
const NOAH = person("noah", "Noah Castellan", "noah", require("../assets/sample/noah.jpg"));
const FRIENDS = [THEO, PRIYA, JONAS, ELISE, NOAH];

const PHOTOS: Record<string, number[]> = {
  "sample-picnic": [
    require("../assets/sample/picnic-1.jpg"),
    require("../assets/sample/picnic-2.jpg"),
    require("../assets/sample/picnic-3.jpg"),
  ],
  "sample-gig": [
    require("../assets/sample/gig-1.jpg"),
    require("../assets/sample/gig-2.jpg"),
    require("../assets/sample/gig-3.jpg"),
  ],
  "sample-sunset": [require("../assets/sample/hike-1.jpg")],
};
// How many photos each memory says it has; the cards show the first few.
const PHOTO_COUNTS: Record<string, number> = { "sample-picnic": 8, "sample-gig": 5, "sample-sunset": 1 };

const plan = (
  id: string,
  title: string,
  date: string,
  time: string,
  location: string,
  going: Person[],
  extra: Partial<Plan> = {},
): Plan => ({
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

/** Every sample plan, with days counted from `now` so the screens always look current. */
function samplePlans(now: Date) {
  // Kept inside one month where possible, so "Coming up this month" has plans under it.
  const lastOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const left = lastOfMonth - now.getDate();
  const inDays = (days: number) => dayKey(addDays(now, Math.min(days, Math.max(left, 0))));
  const nextMonth = (day: number) => dayKey(new Date(now.getFullYear(), now.getMonth() + 1, day));
  const ago = (days: number) => dayKey(addDays(now, -days));
  const today = dayKey(now);

  const upcoming = [
    plan("brunch", "Sunday brunch at the canal", inDays(2), "11:00", "12 Canal Street", [MAYA, THEO, PRIYA, JONAS, ELISE], {
      isMine: true,
    }),
    plan("film", "Outdoor film night", inDays(4), "20:30", "Rosewood Park", [THEO, NOAH, PRIYA], { myStatus: "pending" }),
    plan("climb", "Climbing after work", inDays(5), "18:30", "48 Foundry Lane", [JONAS, NOAH, MAYA]),
    plan("supper", "Supper club: dumplings", inDays(8), "19:00", "7 Orchard Row", [PRIYA, ELISE, THEO, MAYA], { isMine: true }),
    plan("market", "Winter market wander", inDays(11), "15:00", "Harbour Square", [ELISE, JONAS, NOAH, MAYA, THEO, PRIYA]),
    plan("hike", "New Year's morning hike", nextMonth(1), "09:00", "Miller's Ridge trailhead", [THEO, JONAS, MAYA]),
    plan("quiz", "Pub quiz rematch", nextMonth(9), "19:30", "21 Lantern Street", [NOAH, ELISE, PRIYA, MAYA]),
  ];
  // Today's plans: only the calendar shows these, Home starts from the next plan.
  const todays = [
    plan("ramen", "Ramen lunch", today, "12:30", "15 Juniper Street", [PRIYA, MAYA], { isMine: true }),
    plan("games", "Board game night", today, "19:30", "Elise's place", [ELISE, THEO, NOAH, JONAS, MAYA]),
  ];
  const past = [
    plan("picnic", "Picnic in Rosewood Park", ago(6), "16:00", "Rosewood Park", [THEO, PRIYA, JONAS, ELISE, MAYA], { isMine: true }),
    plan("bake", "Cookie bake-off", ago(10), "14:00", "7 Orchard Row", [PRIYA, ELISE, MAYA]),
    plan("gig", "Gig night", ago(15), "21:00", "33 Lantern Street", [THEO, NOAH, PRIYA, MAYA]),
    plan("run", "Morning run club", ago(20), "07:30", "Rosewood Park", [JONAS, MAYA]),
    plan("sunset", "Sunset hike", ago(34), "17:00", "Miller's Ridge trailhead", [JONAS, THEO, ELISE, NOAH, PRIYA, MAYA]),
    plan("museum", "Museum late opening", ago(41), "19:00", "9 Gallery Row", [ELISE, NOAH, MAYA]),
  ];
  return { upcoming, todays, past };
}

const ME: GetMeOutput = {
  me: MAYA,
  displayName: "Maya",
  email: "maya@example.com",
  bio: "Always up for brunch, a hike or a gig.",
  inviteTo: null,
  weekStartsOnSunday: false,
  emailNotifications: true,
  pushNotifications: false,
  language: "en",
  timeZone: "Europe/Amsterdam",
  holidayCountry: "NL",
  friendCount: FRIENDS.length,
  sentFriendRequests: 0,
  plansMade: 4,
  pendingFriendRequests: 0,
  unreadActivity: 2,
};

/** What Home shows in sample-data mode. */
export function sampleHome(now: Date = new Date()): {
  me: GetMeOutput;
  plans: Plan[];
  memories: ListMemoriesOutput["memories"];
} {
  const { upcoming, past } = samplePlans(now);
  const memories = past
    .filter((p) => PHOTOS[p.id])
    .map((p) => ({
      planId: p.id,
      title: p.title,
      date: p.date ?? "",
      photoCount: PHOTO_COUNTS[p.id] ?? 0,
      photos: (PHOTOS[p.id] ?? []).map((file, i) => ({ id: `${p.id}-photo-${i}`, url: picture(file) })),
    }));
  return { me: ME, plans: upcoming, memories };
}

/** What Calendar shows in sample-data mode for the days `from` to `to`. */
export function sampleCalendar(from: string, to: string, now: Date = new Date()) {
  const { upcoming, todays, past } = samplePlans(now);
  return {
    weekStartsOnSunday: ME.weekStartsOnSunday,
    plans: [...past, ...todays, ...upcoming].filter((p) => p.date !== null && p.date >= from && p.date <= to),
  };
}

/** What Profile shows in sample-data mode. */
export function sampleProfile(now: Date = new Date()): GetMeOutput & { history: GetMyPlanHistoryOutput } {
  const { upcoming, todays, past } = samplePlans(now);
  return {
    ...ME,
    history: { upcomingCount: upcoming.length + todays.length, pastCount: past.length, pastPlans: past, nextOffset: null },
  };
}

/** The country the sample account lives in. */
export const SAMPLE_HOLIDAY_COUNTRY = "NL";

/** The Netherlands' public holidays that fall on the same date every year, for the sample calendar. */
export function sampleHolidays(year: number): ListHolidaysOutput["holidays"] {
  return [
    { date: `${year}-01-01`, name: "New Year's Day", localName: "Nieuwjaarsdag" },
    { date: `${year}-12-25`, name: "Christmas Day", localName: "Eerste Kerstdag" },
    { date: `${year}-12-26`, name: "St. Stephen's Day", localName: "Tweede Kerstdag" },
  ];
}

/** Made-up busy days for the sample friends: a few days a month each, different per friend. */
export function sampleBusyDays(friendIds: string[], from: string, to: string): ListFriendBusyDaysOutput {
  return {
    friends: friendIds.map((userId) => {
      const shift = FRIENDS.findIndex((friend) => friend.userId === userId) + 1;
      const days: string[] = [];
      for (let day = parseDay(from); dayKey(day) <= to; day = addDays(day, 1)) {
        if ((day.getDate() + shift * 2) % 6 === 0 || (day.getDay() === 6 && shift % 2 === 1)) days.push(dayKey(day));
      }
      return { userId, days };
    }),
  };
}

/** The same made-up busy days as whole busy days, for the calendar's hour view. */
export function sampleBusyHours(friendIds: string[], from: string, to: string) {
  return sampleBusyDays(friendIds, from, to).friends.map((friend) => ({
    userId: friend.userId,
    busy: friend.days.map((date) => ({ date, start: null, end: null })),
  }));
}

export function sampleFriends(): ListFriendsOutput {
  return { friends: FRIENDS, requests: [] };
}

/** Friends the sample profile is due to catch up with. */
export function sampleCatchUps(now: Date = new Date()): ListFriendsToCatchUpOutput {
  return {
    people: [
      { person: NOAH, lastSeen: dayKey(addDays(now, -41)) },
      { person: JONAS, lastSeen: dayKey(addDays(now, -76)) },
      { person: ELISE, lastSeen: null },
    ],
  };
}

export function sampleGroups(): ListGroupsOutput {
  return {
    groups: [
      { id: "sample-group-brunch", name: "Brunch club", emoji: "🥞", description: null, avatarUrl: null, memberCount: 5 },
      { id: "sample-group-climb", name: "Climbing crew", emoji: "🧗", description: null, avatarUrl: null, memberCount: 4 },
    ],
    invitations: [],
  };
}

/** What a group's page shows in sample-data mode; an unknown id opens the brunch club. */
export function sampleGroup(id: string): GetGroupOutput {
  const groups = sampleGroups().groups;
  const group = groups.find((g) => g.id === id) ?? groups[0];
  if (!group) throw new Error("No sample groups");
  const climbing = group.id === "sample-group-climb";
  const others = climbing ? [MAYA, JONAS, NOAH] : [PRIYA, MAYA, ELISE, JONAS];
  return {
    group: {
      ...group,
      description: climbing ? "Tuesday nights at the wall, weekends outdoors." : "Sunday regulars. Always hunting for a new spot.",
    },
    members: [
      { person: THEO, isAdmin: true, isCreator: true },
      ...others.map((p, i) => ({ person: p, isAdmin: i === 0, isCreator: false })),
    ],
    invited: [],
    isCreator: false,
    isAdmin: false,
    isInvited: false,
  };
}

/** The friends in a sample group, for picking a whole group in New plan. */
export function sampleGroupMemberIds(id: string): string[] {
  const members = id === "sample-group-climb" ? [THEO, JONAS, NOAH] : [THEO, PRIYA, ELISE, JONAS];
  return members.map((member) => member.userId);
}

/** What a plan's details show in sample-data mode; an unknown id opens the brunch. */
export function samplePlan(
  id: string,
  now: Date = new Date(),
): GetPlanOutput & { comments: ListPlanCommentsOutput["comments"]; photos: ListPlanPhotosOutput["photos"] } {
  const { upcoming, todays, past } = samplePlans(now);
  const all = [...upcoming, ...todays, ...past];
  const found = all.find((p) => p.id === id) ?? all[0];
  if (!found) throw new Error("No sample plans");
  const organiser = found.isMine ? MAYA : (found.going[0] ?? MAYA);
  const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  const comment = (n: number, author: Person, text: string, minutes: number) => ({
    id: `${found.id}-comment-${n}`,
    author,
    text,
    createdAt: minutesAgo(minutes),
    isMine: author === MAYA,
  });
  return {
    plan: found,
    notes: "Table booked for six by the window. Bring an appetite!",
    linkUrl: null,
    linkLabel: null,
    latitude: null,
    longitude: null,
    organiser,
    canManage: found.isMine,
    guests: [
      ...found.going.map((p) => ({
        person: p,
        status: "confirmed" as const,
        role: p === organiser ? ("organiser" as const) : ("guest" as const),
      })),
      ...FRIENDS.filter((p) => !found.going.includes(p))
        .slice(0, 3)
        .map((p, at) => ({ person: p, status: at < 2 ? ("pending" as const) : ("declined" as const), role: "guest" as const })),
    ],
    dateOptions: [],
    ideas: [],
    comments: [
      comment(1, THEO, "I'm in. I'll bring the good coffee beans.", 190),
      comment(2, PRIYA, "Can we get the corner table again?", 95),
      comment(3, MAYA, "Already booked it!", 40),
    ],
    photos: (PHOTOS[found.id] ?? []).map((file, i) => ({
      id: `${found.id}-photo-${i}`,
      url: picture(file),
      by: found.going[i % found.going.length] ?? MAYA,
      isMine: false,
    })),
  };
}

/** Home as a brand-new account sees it: no photo, no friends and no plans yet. */
export function sampleNewHome(): ReturnType<typeof sampleHome> {
  return {
    me: { ...ME, me: { ...ME.me, avatarUrl: null }, friendCount: 0, sentFriendRequests: 0, plansMade: 0, unreadActivity: 0 },
    plans: [],
    memories: [],
  };
}
