// Live checks of plan polls against a running server, with two throwaway accounts. They run only when both
// accounts' tokens are given, and they create, change and delete only the plans they make themselves.
import { afterAll, describe, expect, it } from "vitest";

const api = process.env["PLAN_LINK_TEST_API"];
const organiser = process.env["PLAN_LINK_TEST_ORGANISER_TOKEN"];
const other = process.env["PLAN_LINK_TEST_OTHER_TOKEN"];
const db = process.env["VITE_SUPABASE_URL"];
const key = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
const enabled = !!api && !!organiser && !!other && !!db && !!key;

type Reply = { status: number; data: unknown };

async function call(token: string, method: string, path: string, input?: Record<string, unknown>): Promise<Reply> {
  const query =
    input && (method === "GET" || method === "DELETE") ? `?input=${encodeURIComponent(JSON.stringify(input))}` : "";
  const response = await fetch(`${api}/api/public${path}${query}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "API-Version": "1" },
    ...(input && method !== "GET" && method !== "DELETE" ? { body: JSON.stringify(input) } : {}),
  });
  const text = await response.text();
  return { status: response.status, data: text ? JSON.parse(text) : null };
}

async function rest(token: string | null, method: string, path: string, body?: unknown): Promise<Reply> {
  const response = await fetch(`${db}/rest/v1/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token ?? key}`, apikey: key ?? "", "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  return { status: response.status, data: text ? JSON.parse(text) : null };
}

type Option = { id: string; yesCount: number; myVote: string | null };
type Detail = {
  plan: { date: string | null; endDate: string | null; time: string | null; dateConfirmed: boolean };
  dateOptions: (Option & { date: string; endDate?: string | null })[];
  timeOptions: (Option & { startTime: string })[];
  ideas: (Option & { title: string; chosen: boolean })[];
  poll: { deadline: string | null; closed: boolean; ideasPickOne: boolean };
  outsideGuests: { name: string; going: boolean }[];
};
const detail = async (token: string, id: string) => (await call(token, "GET", `/plans/${id}`, {})).data as Detail;
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const POLL = {
  dates: [{ date: "2027-06-12" }, { date: "2027-06-18", endDate: "2027-06-20" }],
  times: [{ time: "18:00" }, { time: "20:30", endTime: "23:00" }],
  ideas: ["Bowling", "Pizza night"],
  ideasPickOne: true,
};

describe.skipIf(!enabled)("live plan polls", () => {
  const made: string[] = [];
  const o = organiser ?? "";
  const g = other ?? "";
  let planId = "";
  let link = "";

  afterAll(async () => {
    for (const id of made) await call(o, "DELETE", `/plans/${id}`, {});
  });

  const make = async (input: Record<string, unknown>) => {
    const reply = await call(o, "POST", "/plans", input);
    const id = (reply.data as { id?: string } | null)?.id;
    if (reply.status === 200 && id) made.push(id);
    return { ...reply, id: id ?? "" };
  };

  it("a plan needs a day, or the day put to a vote; a vote needs two different choices", async () => {
    expect((await make({ title: "No day" })).status).toBe(400);
    expect((await make({ title: "One choice", poll: { dates: [{ date: "2027-06-12" }] } })).status).toBe(400);
    expect(
      (await make({ title: "Same twice", poll: { dates: [{ date: "2027-06-12" }, { date: "2027-06-12" }] } })).status,
    ).toBe(400);
    expect((await make({ title: "Late", date: "2027-06-12", poll: { ideas: ["A", "B"], deadline: day(-3) } })).status).toBe(400);
  });

  it("the organiser can put the day, the time and what to do to a vote, with a deadline", async () => {
    const reply = await make({ title: "Poll test plan", poll: { ...POLL, deadline: day(2) } });
    expect(reply.status).toBe(200);
    planId = reply.id;
    const plan = await detail(o, planId);
    expect(plan.plan.dateConfirmed).toBe(false);
    expect(plan.plan.date).toBeNull();
    expect(plan.dateOptions.map((d) => [d.date, d.endDate ?? null])).toEqual([
      ["2027-06-12", null],
      ["2027-06-18", "2027-06-20"],
    ]);
    expect(plan.timeOptions.map((t) => t.startTime)).toEqual(["18:00", "20:30"]);
    expect(plan.ideas.map((i) => i.title)).toEqual(["Bowling", "Pizza night"]);
    expect(plan.poll).toEqual({ deadline: day(2), closed: false, ideasPickOne: true });
  });

  it("only people on the plan can see the poll or vote", async () => {
    expect((await call(g, "GET", `/plans/${planId}`, {})).status).toBe(404);
    const option = (await detail(o, planId)).dateOptions[0]?.id;
    expect((await call(g, "POST", `/date-options/${option}/vote`, { vote: "yes" })).status).not.toBe(200);
    expect((await detail(o, planId)).dateOptions[0]?.yesCount).toBe(0);
  });

  it("a guest ticks every day and time that works, and one idea where one may be picked", async () => {
    link = ((await call(o, "POST", `/plans/${planId}/link`)).data as { url: string }).url.split("/").pop() ?? "";
    expect((await rest(g, "POST", "rpc/join_event_via_invite", { _token: link, _status: "confirmed" })).status).toBe(200);
    const plan = await detail(g, planId);
    for (const option of plan.dateOptions) {
      expect((await call(g, "POST", `/date-options/${option.id}/vote`, { vote: "yes" })).status).toBe(200);
    }
    expect((await call(g, "POST", `/time-options/${plan.timeOptions[1]?.id}/vote`, { vote: "yes" })).status).toBe(200);
    expect((await call(g, "POST", `/idea-options/${plan.ideas[0]?.id}/vote`, { vote: "yes" })).status).toBe(200);
    expect((await call(g, "POST", `/idea-options/${plan.ideas[1]?.id}/vote`, { vote: "yes" })).status).toBe(200);
    const after = await detail(g, planId);
    expect(after.dateOptions.map((d) => [d.yesCount, d.myVote])).toEqual([[1, "yes"], [1, "yes"]]);
    expect(after.timeOptions.map((t) => [t.yesCount, t.myVote])).toEqual([[0, null], [1, "yes"]]);
    // The second pick replaced the first.
    expect(after.ideas.map((i) => [i.yesCount, i.myVote])).toEqual([[0, null], [1, "yes"]]);
  });

  it("someone without an account votes from the link by name; the page gets counts, never names", async () => {
    const before = await rest(null, "POST", "rpc/get_invite_polls", { _token: link });
    expect(before.status).toBe(200);
    expect(JSON.stringify(before.data)).not.toMatch(/user_id|name|guest/i);
    const polls = before.data as { dates: { id: string; yes: number }[]; ideas: { id: string }[]; times: { id: string }[] };
    expect(polls.dates.map((d) => d.yes)).toEqual([1, 1]);

    const vote = await rest(null, "POST", "rpc/vote_on_invite_as_guest", {
      _token: link,
      _name: "Maya",
      _date_ids: [polls.dates[0]?.id],
      _time_ids: [polls.times[0]?.id],
      // Two ideas on a pick-one poll: only the first counts.
      _what_ids: polls.ideas.map((i) => i.id),
    });
    expect(vote.status).toBe(200);
    const guestKey = vote.data as string;

    const plan = await detail(o, planId);
    expect(plan.dateOptions.map((d) => d.yesCount)).toEqual([2, 1]);
    expect(plan.timeOptions.map((t) => t.yesCount)).toEqual([1, 1]);
    expect(plan.ideas.map((i) => i.yesCount)).toEqual([1, 1]);
    expect(plan.outsideGuests).toEqual([expect.objectContaining({ name: "Maya", going: true })]);

    // The same browser sees its own ticks again and can change them.
    const mine = (await rest(null, "POST", "rpc/get_invite_polls", { _token: link, _guest_key: guestKey })).data as {
      dates: { mine: boolean }[];
    };
    expect(mine.dates.map((d) => d.mine)).toEqual([true, false]);
    await rest(null, "POST", "rpc/vote_on_invite_as_guest", {
      _token: link, _name: "Maya", _guest_key: guestKey, _date_ids: [polls.dates[1]?.id],
    });
    expect((await detail(o, planId)).dateOptions.map((d) => d.yesCount)).toEqual([1, 2]);

    // The votes can't be read or written directly, signed in or not.
    for (const token of [null, g]) {
      const read = await rest(token, "GET", "event_link_guest_votes?select=*");
      expect(read.status === 200 ? (read.data as unknown[]).length : 0).toBe(0);
    }
  });

  it("only the organisers pick the winners, and picking settles the plan", async () => {
    const plan = await detail(o, planId);
    const trip = plan.dateOptions[1]?.id;
    expect((await call(g, "POST", `/plans/${planId}/confirm-date`, { optionId: trip })).status).toBe(403);
    expect((await call(g, "POST", `/plans/${planId}/confirm-time`, { optionId: plan.timeOptions[1]?.id })).status).toBe(403);
    expect((await call(g, "POST", `/plans/${planId}/confirm-idea`, { optionId: plan.ideas[1]?.id })).status).toBe(403);

    expect((await call(o, "POST", `/plans/${planId}/confirm-time`, { optionId: plan.timeOptions[1]?.id })).status).toBe(200);
    expect((await call(o, "POST", `/plans/${planId}/confirm-date`, { optionId: trip })).status).toBe(200);
    expect((await call(o, "POST", `/plans/${planId}/confirm-idea`, { optionId: plan.ideas[1]?.id })).status).toBe(200);
    const after = await detail(o, planId);
    // Setting the day of a trip keeps the time that was already chosen.
    expect(after.plan).toMatchObject({ date: "2027-06-18", endDate: "2027-06-20", time: "20:30", dateConfirmed: true });
    expect(after.dateOptions).toEqual([]);
    expect(after.timeOptions).toEqual([]);
    expect(after.ideas.map((i) => i.chosen)).toEqual([false, true]);
  });

  it("nobody can vote once the deadline day has passed", async () => {
    const reply = await make({ title: "Deadline test plan", date: "2027-07-01", poll: { ideas: ["Sushi", "Tacos"], deadline: day(1) } });
    const id = reply.id;
    const token = ((await call(o, "POST", `/plans/${id}/link`)).data as { url: string }).url.split("/").pop() ?? "";
    await rest(g, "POST", "rpc/join_event_via_invite", { _token: token, _status: "confirmed" });
    const idea = (await detail(g, id)).ideas[0]?.id;
    expect((await call(g, "POST", `/idea-options/${idea}/vote`, { vote: "yes" })).status).toBe(200);

    // The organiser's own plan row: move the deadline into the past.
    expect((await rest(o, "PATCH", `events?id=eq.${id}`, { poll_deadline: day(-3) })).status).toBeLessThan(300);
    const closed = await detail(g, id);
    expect(closed.poll.closed).toBe(true);
    expect((await call(g, "POST", `/idea-options/${closed.ideas[1]?.id}/vote`, { vote: "yes" })).status).toBe(409);
    const guest = await rest(null, "POST", "rpc/vote_on_invite_as_guest", { _token: token, _name: "Late Lee", _what_ids: [idea] });
    expect(guest.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(guest.data)).toMatch(/Voting has closed/);
    // The vote cast in time still counts, and the organiser can still pick.
    expect((await detail(o, id)).ideas.map((i) => i.yesCount)).toEqual([1, 0]);
    expect((await call(o, "POST", `/plans/${id}/confirm-idea`, { optionId: idea })).status).toBe(200);
  });
});
