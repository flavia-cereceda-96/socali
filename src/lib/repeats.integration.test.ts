// Live checks of repeating unavailable time and repeating plans against a running server, with two throwaway
// accounts. They run only when both accounts' tokens are given, and they remove everything they make.
import { afterAll, describe, expect, it } from "vitest";

const api = process.env["PLAN_LINK_TEST_API"];
const owner = process.env["PLAN_LINK_TEST_ORGANISER_TOKEN"];
const friend = process.env["PLAN_LINK_TEST_OTHER_TOKEN"];
const db = process.env["VITE_SUPABASE_URL"];
const key = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
const enabled = !!api && !!owner && !!friend && !!db && !!key;

type Reply = { status: number; data: unknown; text: string };

async function call(token: string, method: string, path: string, input?: Record<string, unknown>): Promise<Reply> {
  const query =
    input && (method === "GET" || method === "DELETE") ? `?input=${encodeURIComponent(JSON.stringify(input))}` : "";
  const response = await fetch(`${api}/api/public${path}${query}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "API-Version": "1" },
    ...(input && method !== "GET" && method !== "DELETE" ? { body: JSON.stringify(input) } : {}),
  });
  const text = await response.text();
  return { status: response.status, data: text ? JSON.parse(text) : null, text };
}

const userIdOf = (token: string) =>
  (JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()) as { sub: string }).sub;

const DAY_MS = 86_400_000;
const shift = (day: string, by: number) => new Date(Date.parse(day) + by * DAY_MS).toISOString().slice(0, 10);

type Block = { id: string; date: string; start: string | null; end: string | null; label: string | null; repeat?: string | null };
type Plan = {
  id: string;
  date: string | null;
  time: string | null;
  myStatus: string;
  repeat?: string | null;
  seriesId?: string | null;
  pollStatus?: string | null;
  pollDeadline?: string | null;
};
type Busy = { friends: { userId: string; busy: { date: string; start: string | null; end: string | null }[] }[] };

describe.skipIf(!enabled)("live repeating unavailable time and repeating plans", () => {
  const o = owner ?? "";
  const f = friend ?? "";
  const ownerId = enabled ? userIdOf(o) : "";
  const friendId = enabled ? userIdOf(f) : "";
  const blocks: string[] = [];
  const planIds = new Set<string>();
  let friends = false;

  // Four days from now the first date is inside its voting days (7 to 2 days before); the next one is not yet.
  const today = new Date().toISOString().slice(0, 10);
  const first = shift(today, 4);
  const lastDay = shift(first, 21);
  let series: Plan[] = [];

  const ownerPlans = async () =>
    ((await call(o, "GET", "/plans", { from: first, to: shift(first, 40) })).data as { plans: Plan[] }).plans.filter(
      (p) => planIds.has(p.id) || (p.seriesId && series[0]?.seriesId === p.seriesId),
    );

  afterAll(async () => {
    for (const id of blocks) await call(o, "DELETE", `/unavailable/${id}`, { id });
    for (const id of planIds) await call(o, "DELETE", `/plans/${id}`, { id });
    if (friends) await call(o, "DELETE", `/people/${friendId}`, { id: friendId });
  });

  it("a weekly block falls on every week until its last day, and one day can be freed on its own", async () => {
    expect((await call(o, "POST", "/unavailable", { date: "2027-09-06", repeat: "weekly", repeatUntil: "2027-09-01" })).status).toBe(400);
    const made = await call(o, "POST", "/unavailable", {
      date: "2027-09-06",
      start: "09:00",
      end: "11:00",
      label: "Secret admin",
      repeat: "weekly",
      repeatUntil: "2027-09-27",
    });
    expect(made.status).toBe(200);
    const id = (made.data as Block).id;
    blocks.push(id);
    expect(made.data).toMatchObject({ date: "2027-09-06", repeat: "weekly", repeatUntil: "2027-09-27" });

    const list = async () =>
      ((await call(o, "GET", "/unavailable", { from: "2027-09-01", to: "2027-10-15" })).data as { blocks: Block[] }).blocks.filter(
        (b) => b.id === id,
      );
    expect((await list()).map((b) => b.date)).toEqual(["2027-09-06", "2027-09-13", "2027-09-20", "2027-09-27"]);
    expect((await list()).every((b) => b.label === "Secret admin" && b.start === "09:00")).toBe(true);

    expect((await call(o, "DELETE", `/unavailable/${id}`, { id, date: "2027-09-13" })).status).toBe(200);
    expect((await list()).map((b) => b.date)).toEqual(["2027-09-06", "2027-09-20", "2027-09-27"]);
  });

  it("a friend sees a repeating block as busy hours on each of its days, without the freed day or the label", async () => {
    const asked = await call(o, "POST", "/friends", { userId: friendId });
    expect([200, 409]).toContain(asked.status);
    friends = true;
    const waiting = (await call(f, "GET", "/friends")).data as { requests: { id: string; from: { userId: string } }[] };
    const request = waiting.requests.find((r) => r.from.userId === ownerId);
    if (request) {
      expect((await call(f, "POST", `/friend-requests/${request.id}`, { id: request.id, accept: true })).status).toBe(200);
    }

    // Every day for three days, whole days.
    const daily = await call(o, "POST", "/unavailable", { date: "2027-10-04", repeat: "daily", repeatUntil: "2027-10-06" });
    expect(daily.status).toBe(200);
    blocks.push((daily.data as Block).id);

    const hours = (await call(f, "GET", "/friends/busy-hours", { friendIds: [ownerId], from: "2027-09-01", to: "2027-10-10" })) as Reply & {
      data: Busy;
    };
    expect(hours.data.friends[0]?.busy).toEqual([
      { date: "2027-09-06", start: "09:00", end: "11:00" },
      { date: "2027-09-20", start: "09:00", end: "11:00" },
      { date: "2027-09-27", start: "09:00", end: "11:00" },
      { date: "2027-10-04", start: null, end: null },
      { date: "2027-10-05", start: null, end: null },
      { date: "2027-10-06", start: null, end: null },
    ]);
    expect(hours.text).not.toContain("Secret");

    // Only whole days count for the day-only answer.
    const days = await call(f, "GET", "/friends/busy-days", { friendIds: [ownerId], from: "2027-09-01", to: "2027-10-10" });
    expect((days.data as { friends: { days: string[] }[] }).friends[0]?.days).toEqual(["2027-10-04", "2027-10-05", "2027-10-06"]);
  });

  it("a plan that repeats can't start with a poll, and a vote before each date needs a plan that repeats", async () => {
    const both = await call(o, "POST", "/plans", { title: "Both", date: first, repeat: "weekly", poll: { ideas: ["A", "B"] } });
    expect(both.status).toBe(400);
    const alone = await call(o, "POST", "/plans", { title: "Alone", date: first, voteEachTime: { day: true } });
    expect(alone.status).toBe(400);
    const untimed = await call(o, "POST", "/plans", { title: "No time", date: first, repeat: "weekly", voteEachTime: { time: true } });
    expect(untimed.status).toBe(400);
  });

  it("a weekly plan becomes one plan per date, each with the friend invited and their own answer", async () => {
    const made = await call(o, "POST", "/plans", {
      title: "Repeat check run",
      date: first,
      time: "19:00",
      endTime: "21:00",
      repeat: "weekly",
      repeatUntil: lastDay,
      inviteUserIds: [friendId],
      voteEachTime: { day: true, time: true, what: true },
    });
    expect(made.status).toBe(200);
    const plan = made.data as Plan & { invitedCount: number };
    expect(plan).toMatchObject({ date: first, time: "19:00", repeat: "weekly", invitedCount: 1 });
    expect(plan.seriesId).toBeTruthy();
    series = [plan];

    series = await ownerPlans();
    for (const p of series) planIds.add(p.id);
    expect(series.map((p) => p.date)).toEqual([first, shift(first, 7), shift(first, 14), shift(first, 21)]);
    expect(new Set(series.map((p) => p.seriesId)).size).toBe(1);

    const theirs = ((await call(f, "GET", "/plans", { from: first, to: shift(first, 40) })).data as { plans: Plan[] }).plans.filter((p) =>
      planIds.has(p.id),
    );
    expect(theirs.map((p) => p.myStatus)).toEqual(["pending", "pending", "pending", "pending"]);
  });

  it("the vote on the next date is open with the booked day and time as options and no ideas yet; later dates wait", async () => {
    expect(series.map((p) => p.pollStatus ?? null)).toEqual(["open", null, null, null]);
    expect(series[0]?.pollDeadline).toBe(shift(first, -2));
    // The booked day and time stay on the plan while the group votes.
    expect(series[0]).toMatchObject({ date: first, time: "19:00" });

    const detail = (await call(f, "GET", `/plans/${series[0]?.id}`, { id: series[0]?.id ?? "" })).data as {
      poll: { questions: string[]; guestsCanAdd: boolean; status: string };
      dateOptions: { date: string }[];
      timeOptions: { startTime: string; endTime: string | null }[];
      ideas: { title: string }[];
    };
    expect(detail.poll).toMatchObject({ status: "open", guestsCanAdd: true, questions: ["day", "time", "idea"] });
    expect(detail.dateOptions.map((d) => d.date)).toEqual([first]);
    expect(detail.timeOptions).toMatchObject([{ startTime: "19:00", endTime: "21:00" }]);
    expect(detail.ideas).toEqual([]);

    // Friends fill in what to do themselves.
    const idea = await call(f, "POST", `/plans/${series[0]?.id}/poll-options`, { id: series[0]?.id ?? "", kind: "idea", title: "Bowling" });
    expect(idea.status).toBe(200);
  });

  it("nobody says going on a date that is being voted on; other dates are answered one by one", async () => {
    const voting = await call(f, "POST", `/plans/${series[0]?.id}/rsvp`, { id: series[0]?.id ?? "", status: "confirmed" });
    expect(voting.status).toBe(409);
    const second = await call(f, "POST", `/plans/${series[1]?.id}/rsvp`, { id: series[1]?.id ?? "", status: "confirmed" });
    expect(second.status).toBe(200);
    const theirs = ((await call(f, "GET", "/plans", { from: first, to: shift(first, 40) })).data as { plans: Plan[] }).plans.filter((p) =>
      planIds.has(p.id),
    );
    expect(theirs.map((p) => p.myStatus)).toEqual(["pending", "confirmed", "pending", "pending"]);
  });

  it("a cancelled date stays cancelled, and only the organiser can stop the repeat", async () => {
    const last = series[3]?.id ?? "";
    expect((await call(o, "DELETE", `/plans/${last}`, { id: last })).status).toBe(200);
    planIds.delete(last);
    // Asking for the coming dates again makes nothing new.
    const again = await fetch(`${db}/rest/v1/rpc/extend_plan_series`, {
      method: "POST",
      headers: { Authorization: `Bearer ${o}`, apikey: key ?? "", "Content-Type": "application/json" },
      body: JSON.stringify({ _series_id: series[0]?.seriesId }),
    });
    expect(await again.json()).toBe(0);
    expect((await ownerPlans()).map((p) => p.date)).toEqual([first, shift(first, 7), shift(first, 14)]);

    // The friend can neither stop it nor make dates for it.
    expect((await call(f, "DELETE", `/plans/${series[1]?.id}/series`, { id: series[1]?.id ?? "" })).status).toBe(403);
    const theirs = await fetch(`${db}/rest/v1/rpc/extend_plan_series`, {
      method: "POST",
      headers: { Authorization: `Bearer ${f}`, apikey: key ?? "", "Content-Type": "application/json" },
      body: JSON.stringify({ _series_id: series[0]?.seriesId }),
    });
    expect(theirs.ok).toBe(false);

    const stopped = await call(o, "DELETE", `/plans/${series[1]?.id}/series`, { id: series[1]?.id ?? "" });
    expect(stopped.status).toBe(200);
    expect(stopped.data).toEqual({ removed: 1 });
    planIds.delete(series[2]?.id ?? "");
    const left = await ownerPlans();
    expect(left.map((p) => p.date)).toEqual([first, shift(first, 7)]);
    expect(left.map((p) => p.repeat ?? null)).toEqual([null, null]);
  });
});
