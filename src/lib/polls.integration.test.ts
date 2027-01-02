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
    headers: { Authorization: `Bearer ${token ?? key}`, apikey: key ?? "", "Content-Type": "application/json", Prefer: "return=representation" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  return { status: response.status, data: text ? JSON.parse(text) : null };
}

type Option = { id: string; yesCount: number; myVote: string | null; addedBy?: string; canRemove?: boolean };
type Detail = {
  plan: {
    date: string | null;
    endDate: string | null;
    time: string | null;
    endTime: string | null;
    dateConfirmed: boolean;
    myStatus: string;
    goingCount: number;
    pollStatus: string | null;
    pollVoted: boolean;
  };
  guests: { person: { userId: string }; status: string; votedForThis?: boolean }[];
  dateOptions: (Option & { date: string; endDate?: string | null })[];
  timeOptions: (Option & { startTime: string; endTime: string | null })[];
  ideas: (Option & { title: string; chosen: boolean })[];
  poll: {
    deadline: string | null;
    closed: boolean;
    ideasPickOne: boolean;
    status: string | null;
    questions: string[];
    guestsCanAdd?: boolean;
    iVoted?: boolean;
    votedCount?: number;
    peopleCount?: number;
    voters?: { userId: string }[];
    missing?: { userId: string }[];
    ballots?: unknown[];
    myVotes?: { day: boolean | null; time: boolean | null; idea: boolean | null };
  };
  outsideGuests: { name: string; going: boolean; status?: string }[];
};
const detail = async (token: string, id: string) => (await call(token, "GET", `/plans/${id}`, {})).data as Detail;
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const userIdOf = (token: string) => (JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()) as { sub: string }).sub;

const POLL = {
  dates: [{ date: "2027-06-12" }, { date: "2027-06-18", endDate: "2027-06-20" }],
  times: [{ time: "18:00" }, { time: "20:30", endTime: "23:00" }],
  ideas: ["Bowling", "Pizza night"],
  ideasPickOne: true,
};

describe.skipIf(!enabled)("live plan polls, in two phases", { timeout: 20_000 }, () => {
  const made: string[] = [];
  const o = organiser ?? "";
  const g = other ?? "";
  const guestId = enabled ? userIdOf(g) : "";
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
  const linkOf = async (id: string) => ((await call(o, "POST", `/plans/${id}/link`)).data as { url: string }).url.split("/").pop() ?? "";

  it("a plan needs a day, or the day put to a vote; a question needs two options unless friends can add", async () => {
    expect((await make({ title: "No day" })).status).toBe(400);
    expect((await make({ title: "One choice", poll: { dates: [{ date: "2027-06-12" }] } })).status).toBe(400);
    expect((await make({ title: "Same twice", poll: { dates: [{ date: "2027-06-12" }, { date: "2027-06-12" }] } })).status).toBe(400);
    expect((await make({ title: "Late", date: "2027-06-12", poll: { ideas: ["A", "B"], deadline: day(-3) } })).status).toBe(400);
    // Voting can't close after the first proposed day.
    expect((await make({ title: "Closes late", poll: { dates: [{ date: day(3) }, { date: day(9) }], deadline: day(5) } })).status).toBe(400);
  });

  it("a plan with a poll opens voting, with its settings", async () => {
    const reply = await make({ title: "Poll test plan", poll: { ...POLL, deadline: day(2) } });
    expect(reply.status).toBe(200);
    planId = reply.id;
    const plan = await detail(o, planId);
    expect(plan.plan).toMatchObject({ dateConfirmed: false, date: null, pollStatus: "open", pollVoted: false });
    expect(plan.dateOptions.map((d) => [d.date, d.endDate ?? null])).toEqual([
      ["2027-06-12", null],
      ["2027-06-18", "2027-06-20"],
    ]);
    expect(plan.timeOptions.map((t) => [t.startTime, t.endTime])).toEqual([["18:00", null], ["20:30", "23:00"]]);
    expect(plan.poll).toMatchObject({
      deadline: day(2), closed: false, ideasPickOne: true, status: "open", questions: ["day", "time", "idea"],
      guestsCanAdd: false, iVoted: false, votedCount: 0, peopleCount: 0,
    });
  });

  it("only people on the plan can see the poll or vote", async () => {
    expect((await call(g, "GET", `/plans/${planId}`, {})).status).toBe(404);
    expect((await call(g, "POST", `/plans/${planId}/votes`, { dateIds: [] })).status).toBe(403);
  });

  it("joining by link while the group votes makes someone still to answer, never going", async () => {
    link = await linkOf(planId);
    const invite = (await call(g, "GET", `/invites/${link}`, {})).data as { pollOpen: boolean };
    expect(invite.pollOpen).toBe(true);
    // Even the older "I'm in" path only joins as pending.
    expect((await call(g, "POST", `/invites/${link}`, { status: "confirmed" })).status).toBe(200);
    const plan = await detail(g, planId);
    expect(plan.plan.myStatus).toBe("pending");
    expect(plan.plan.goingCount).toBe(1);
  });

  it("going is refused while the poll is open, on every path", async () => {
    // The phone's answer route.
    const viaRoute = await call(g, "POST", `/plans/${planId}/rsvp`, { status: "confirmed" });
    expect(viaRoute.status).toBe(409);
    // Straight to the row, as the website does.
    const viaRow = await rest(g, "PATCH", `event_participants?event_id=eq.${planId}&user_id=eq.${guestId}`, { status: "confirmed" });
    expect(viaRow.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(viaRow.data)).toMatch(/still voting/);
    // Someone without an account answering "I'm in" on the link.
    const viaLink = await rest(null, "POST", "rpc/reply_to_invite_as_guest", { _token: link, _name: "Early Ed", _status: "confirmed" });
    expect(viaLink.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(viaLink.data)).toMatch(/still voting/);
    expect((await detail(g, planId)).plan.myStatus).toBe("pending");
    // The organiser's own attendance is not affected.
    expect((await call(o, "POST", `/plans/${planId}/rsvp`, { status: "confirmed" })).status).toBe(200);
  });

  it("votes are sent together, respect just one idea, and never count as going", async () => {
    const plan = await detail(g, planId);
    const sent = await call(g, "POST", `/plans/${planId}/votes`, {
      dateIds: plan.dateOptions.map((d) => d.id),
      timeIds: [plan.timeOptions[1]?.id],
      // Two ideas where one may be picked: only the first counts.
      ideaIds: plan.ideas.map((i) => i.id),
    });
    expect(sent).toMatchObject({ status: 200, data: { firstVote: true } });
    const after = await detail(g, planId);
    expect(after.dateOptions.map((d) => [d.yesCount, d.myVote])).toEqual([[1, "yes"], [1, "yes"]]);
    expect(after.timeOptions.map((t) => [t.yesCount, t.myVote])).toEqual([[0, null], [1, "yes"]]);
    expect(after.ideas.map((i) => [i.yesCount, i.myVote])).toEqual([[1, "yes"], [0, null]]);
    expect(after.plan).toMatchObject({ myStatus: "pending", goingCount: 1, pollVoted: true });
    expect(after.poll).toMatchObject({ iVoted: true, votedCount: 1, peopleCount: 1 });
    // Sending again replaces everything and is a change, not a first vote.
    const again = await call(g, "POST", `/plans/${planId}/votes`, { dateIds: [plan.dateOptions[0]?.id], timeIds: [plan.timeOptions[1]?.id], ideaIds: [plan.ideas[0]?.id] });
    expect(again).toMatchObject({ status: 200, data: { firstVote: false } });
    expect((await detail(g, planId)).dateOptions.map((d) => d.yesCount)).toEqual([1, 0]);
  });

  it("none of these on every question still counts as having voted; the organiser counts once they vote", async () => {
    expect((await detail(o, planId)).poll).toMatchObject({ votedCount: 1, peopleCount: 1 });
    expect((await call(o, "POST", `/plans/${planId}/votes`, { dateIds: [], timeIds: [], ideaIds: [] })).status).toBe(200);
    const plan = await detail(o, planId);
    expect(plan.poll).toMatchObject({ iVoted: true, votedCount: 2, peopleCount: 2, missing: [] });
    expect(plan.dateOptions.map((d) => d.yesCount)).toEqual([1, 0]);
    expect(plan.poll.ballots).toHaveLength(2);
    // Guests never get everyone's choices or who is missing.
    const asGuest = await detail(g, planId);
    expect(asGuest.poll.ballots).toBeUndefined();
    expect(asGuest.poll.missing).toBeUndefined();
  });

  it("a question passed without an answer stays open for that person; \"none of these\" is an answer and is counted", async () => {
    type More = { myMissing?: string[]; partialCount?: number; noneCounts?: Record<string, number>; partialVoters?: { name: string; missing: string[] }[] };
    const more = async (token: string) => {
      const plan = await detail(token, planId);
      return { ...(plan.poll as More), pollMissing: (plan.plan as { pollMissing?: string[] }).pollMissing, ideas: plan.ideas, dates: plan.dateOptions };
    };
    // The organiser said "none of these" to everything; the guest ticked something everywhere.
    expect(await more(g)).toMatchObject({ myMissing: [], partialCount: 0, noneCounts: { day: 1, time: 1, idea: 1 } });

    // The guest votes on what to do and passes the day and the time with "Next".
    const idea = (await more(g)).ideas[0]?.id;
    expect((await call(g, "POST", `/plans/${planId}/votes`, { ideaIds: [idea], answered: ["idea"] })).status).toBe(200);
    const half = await more(g);
    expect(half).toMatchObject({ iVoted: true, votedCount: 2, myMissing: ["day", "time"], partialCount: 1, pollMissing: ["day", "time"] });
    // Skipping is not "none of these", and only organisers see who has questions left.
    expect(half.noneCounts).toEqual({ day: 1, time: 1, idea: 1 });
    expect(half.partialVoters).toBeUndefined();
    expect((await more(o)).partialVoters).toEqual([{ name: expect.any(String), missing: ["day", "time"] }]);
    const listed = ((await call(g, "GET", "/plans", {})).data as { plans: { id: string; pollVoted?: boolean; pollMissing?: string[] }[] }).plans.find((p) => p.id === planId);
    expect(listed).toMatchObject({ pollVoted: true, pollMissing: ["day", "time"] });

    // "None of these" on the day answers it.
    expect((await call(g, "POST", `/plans/${planId}/votes`, { ideaIds: [idea], answered: ["idea", "day"] })).status).toBe(200);
    expect(await more(g)).toMatchObject({ myMissing: ["time"], noneCounts: { day: 2, time: 1, idea: 1 } });

    // An app from before this: a question without picks stays open when something was picked elsewhere.
    expect((await call(g, "POST", `/plans/${planId}/votes`, { ideaIds: [idea] })).status).toBe(200);
    expect((await more(g)).myMissing).toEqual(["day", "time"]);

    // Back to a full vote, as the checks below expect.
    const full = await detail(g, planId);
    await call(g, "POST", `/plans/${planId}/votes`, { dateIds: [full.dateOptions[0]?.id], timeIds: [full.timeOptions[1]?.id], ideaIds: [idea] });
    expect(await more(g)).toMatchObject({ myMissing: [], partialCount: 0, pollMissing: undefined });
  });

  it("someone without an account votes by name, is still to answer, and the page gets counts only", async () => {
    const before = await rest(null, "POST", "rpc/get_invite_polls", { _token: link });
    expect(before.status).toBe(200);
    expect(JSON.stringify(before.data)).not.toMatch(/user_id|guest_key/i);
    const polls = before.data as { status: string; voted: number; dates: { id: string; yes: number }[]; ideas: { id: string }[]; times: { id: string }[] };
    expect(polls).toMatchObject({ status: "open", voted: 2 });

    const vote = await rest(null, "POST", "rpc/send_invite_poll_votes", {
      _token: link, _name: "Maya", _date_ids: [polls.dates[0]?.id], _time_ids: [polls.times[0]?.id], _what_ids: polls.ideas.map((i) => i.id),
    });
    expect(vote.status).toBe(200);
    const guestKey = vote.data as string;

    const plan = await detail(o, planId);
    expect(plan.dateOptions.map((d) => d.yesCount)).toEqual([2, 0]);
    expect(plan.ideas.map((i) => i.yesCount)).toEqual([2, 0]);
    expect(plan.outsideGuests).toEqual([expect.objectContaining({ name: "Maya", going: false, status: "pending" })]);
    expect(plan.poll).toMatchObject({ votedCount: 3, peopleCount: 3 });
    // A pending link guest is not counted as going anywhere.
    const info = (await rest(null, "POST", "rpc/get_invite_details", { _token: link })).data as { going_count: number }[];
    expect(info[0]?.going_count).toBe(1);

    // The same browser sees its own ticks and its state, and can't be marked going yet.
    const mine = (await rest(null, "POST", "rpc/get_invite_polls", { _token: link, _guest_key: guestKey })).data as {
      me: { name: string; status: string; voted: boolean }; dates: { mine: boolean }[];
    };
    expect(mine.me).toEqual({ name: "Maya", status: "pending", voted: true, missing: [] });
    expect(mine.dates.map((d) => d.mine)).toEqual([true, false]);
    const going = await rest(null, "POST", "rpc/reply_to_invite_as_guest", { _token: link, _name: "Maya", _status: "confirmed", _guest_key: guestKey });
    expect(going.status).toBeGreaterThanOrEqual(400);

    // Sending one question only from the link page leaves the others open for that visitor, as a count for others.
    expect((await rest(null, "POST", "rpc/send_invite_poll_answers", { _token: link, _name: "Maya", _guest_key: guestKey, _what_ids: [polls.ideas[0]?.id], _answered: ["what"] })).status).toBe(200);
    const partly = (await rest(null, "POST", "rpc/get_invite_polls", { _token: link, _guest_key: guestKey })).data as { me: { missing: string[] }; partial: number };
    expect(partly).toMatchObject({ partial: 1, me: { missing: ["date", "time"] } });
    expect((await rest(null, "POST", "rpc/get_invite_polls", { _token: link })).data).toMatchObject({ partial: 1 });
    await rest(null, "POST", "rpc/send_invite_poll_votes", { _token: link, _name: "Maya", _guest_key: guestKey, _date_ids: [polls.dates[0]?.id], _time_ids: [polls.times[0]?.id], _what_ids: polls.ideas.map((i) => i.id) });

    // "Can't make it at all": the votes stop counting.
    expect((await rest(null, "POST", "rpc/reply_to_invite_as_guest", { _token: link, _name: "Maya", _status: "declined", _guest_key: guestKey })).status).toBe(200);
    const without = await detail(o, planId);
    expect(without.dateOptions.map((d) => d.yesCount)).toEqual([1, 0]);
    expect(without.poll).toMatchObject({ votedCount: 2, peopleCount: 2 });

    // The votes can't be read or written directly, signed in or not.
    for (const token of [null, g]) {
      const read = await rest(token, "GET", "event_link_guest_votes?select=*");
      expect(read.status === 200 ? (read.data as unknown[]).length : 0).toBe(0);
    }
  });

  it("can't make it at all stops someone's votes counting, and voting brings them back", async () => {
    expect((await call(g, "POST", `/plans/${planId}/rsvp`, { status: "declined" })).status).toBe(200);
    const declined = await detail(o, planId);
    expect(declined.dateOptions.map((d) => d.yesCount)).toEqual([0, 0]);
    expect(declined.poll).toMatchObject({ votedCount: 1, peopleCount: 1 });
    const plan = await detail(g, planId);
    expect((await call(g, "POST", `/plans/${planId}/votes`, { dateIds: [plan.dateOptions[1]?.id], timeIds: [plan.timeOptions[1]?.id], ideaIds: [plan.ideas[1]?.id] })).status).toBe(200);
    const back = await detail(g, planId);
    expect(back.plan.myStatus).toBe("pending");
    expect(back.dateOptions.map((d) => d.yesCount)).toEqual([0, 1]);
  });

  it("options: only with the switch on, one per person per question, and only organisers go around it", async () => {
    // The switch is off: a guest can't add, by the route or straight to the table.
    expect((await call(g, "POST", `/plans/${planId}/poll-options`, { kind: "idea", title: "Karaoke" })).status).toBe(409);
    const direct = await rest(g, "POST", "event_what_options", { event_id: planId, title: "Sneaky", suggested_by: guestId });
    expect(direct.status).toBeGreaterThanOrEqual(400);
    // Organisers may always add.
    const byOrganiser = await call(o, "POST", `/plans/${planId}/poll-options`, { kind: "idea", title: "Karaoke" });
    expect(byOrganiser.status).toBe(200);

    // With the switch on: one each per question, no duplicates, within the limits.
    expect((await rest(o, "PATCH", `events?id=eq.${planId}`, { guests_can_add_options: true })).status).toBeLessThan(300);
    const added = await call(g, "POST", `/plans/${planId}/poll-options`, { kind: "idea", title: "  Mini golf  " });
    expect(added.status).toBe(200);
    expect((await call(g, "POST", `/plans/${planId}/poll-options`, { kind: "idea", title: "Second idea" })).status).toBe(409);
    expect((await call(g, "POST", `/plans/${planId}/poll-options`, { kind: "time", time: "18:00" })).status).toBe(409);
    expect((await call(g, "POST", `/plans/${planId}/poll-options`, { kind: "time", time: "21:00" })).status).toBe(200);
    expect((await call(g, "POST", `/plans/${planId}/poll-options`, { kind: "day", date: "2020-01-01" })).status).toBe(409);

    const plan = await detail(g, planId);
    const mine = plan.ideas.find((i) => i.title === "Mini golf");
    expect(mine).toMatchObject({ addedBy: "me", canRemove: true });
    expect(plan.ideas.find((i) => i.title === "Karaoke")).toMatchObject({ addedBy: "organiser", canRemove: false });
    // A guest removes their own option, not someone else's; organisers remove any.
    const karaoke = plan.ideas.find((i) => i.title === "Karaoke")?.id;
    expect((await call(g, "DELETE", `/plans/${planId}/poll-options`, { kind: "idea", optionId: karaoke })).status).toBe(403);
    expect((await call(g, "DELETE", `/plans/${planId}/poll-options`, { kind: "idea", optionId: mine?.id })).status).toBe(200);
    expect((await call(o, "DELETE", `/plans/${planId}/poll-options`, { kind: "idea", optionId: karaoke })).status).toBe(200);
    expect((await detail(o, planId)).ideas.map((i) => i.title)).toEqual(["Bowling", "Pizza night"]);
  });

  it("a link visitor's own option is saved with their votes, in one go", async () => {
    const sent = await rest(null, "POST", "rpc/send_invite_poll_votes", {
      _token: link, _name: "Nina", _new_options: [{ kind: "what", title: "Picnic" }, { kind: "what", title: "Second" }],
    });
    // Two ideas from one person: the whole send is undone.
    expect(sent.status).toBeGreaterThanOrEqual(400);
    expect((await detail(o, planId)).outsideGuests.some((x) => x.name === "Nina")).toBe(false);
    const ok = await rest(null, "POST", "rpc/send_invite_poll_votes", { _token: link, _name: "Nina", _new_options: [{ kind: "what", title: "Picnic" }] });
    expect(ok.status).toBe(200);
    const plan = await detail(o, planId);
    // Pick-one poll: the idea they added is their one pick.
    expect(plan.ideas.find((i) => i.title === "Picnic")).toMatchObject({ yesCount: 1, addedBy: "friend", canRemove: true });
  });

  it("the day and time can't be edited while the group votes; the name still can", async () => {
    expect((await call(o, "PATCH", `/plans/${planId}`, { date: "2027-06-12" })).status).toBe(409);
    expect((await call(o, "PATCH", `/plans/${planId}`, { time: "19:00" })).status).toBe(409);
    expect((await call(o, "PATCH", `/plans/${planId}`, { title: "Poll test plan, renamed", notes: "Bring snacks" })).status).toBe(200);
  });

  it("a nudge while voting goes to people who haven't voted", async () => {
    // The guest has voted: nobody to nudge.
    expect(((await call(o, "POST", `/plans/${planId}/nudges`, {})).data as { nudged: string[] }).nudged).toEqual([]);
  });

  it("only the organisers set the plan, once, with one notice per person; everyone stays to answer", async () => {
    const plan = await detail(o, planId);
    const choice = { dateOptionId: plan.dateOptions[1]?.id, timeOptionId: plan.timeOptions.find((t) => t.startTime === "20:30")?.id, ideaId: plan.ideas[1]?.id };
    expect((await call(g, "POST", `/plans/${planId}/set`, choice)).status).toBe(403);
    // A choice is needed for every question in the poll.
    expect((await call(o, "POST", `/plans/${planId}/set`, { dateOptionId: choice.dateOptionId })).status).toBe(409);
    const done = await call(o, "POST", `/plans/${planId}/set`, choice);
    expect(done.status).toBe(200);
    expect((await call(o, "POST", `/plans/${planId}/set`, choice)).status).toBe(409);

    const after = await detail(g, planId);
    expect(after.plan).toMatchObject({ date: "2027-06-18", endDate: "2027-06-20", time: "20:30", endTime: "23:00", dateConfirmed: true, pollStatus: "set", myStatus: "pending" });
    expect(after.dateOptions).toEqual([]);
    expect(after.timeOptions).toEqual([]);
    expect(after.ideas.find((i) => i.chosen)?.title).toBe("Pizza night");
    expect(after.poll).toMatchObject({ status: "set", myVotes: { day: true, time: true, idea: true } });
    // Exactly one notice for the guest, not one per question.
    const feed = await rest(g, "GET", `activity_feed?select=type&event_id=eq.${planId}&type=in.(plan_set,date_confirmed,time_confirmed,what_confirmed)`);
    expect((feed.data as { type: string }[]).map((row) => row.type)).toEqual(["plan_set"]);
    // Organisers see who voted for what was chosen.
    expect((await detail(o, planId)).guests.find((x) => x.person.userId === guestId)?.votedForThis).toBe(true);
  });

  it("once the plan is set, going works again, with or without an account", async () => {
    expect((await call(g, "POST", `/plans/${planId}/votes`, { dateIds: [] })).status).toBe(409);
    expect((await call(g, "POST", `/plans/${planId}/rsvp`, { status: "confirmed" })).status).toBe(200);
    expect((await detail(g, planId)).plan).toMatchObject({ myStatus: "confirmed", goingCount: 2 });
    const guest = await rest(null, "POST", "rpc/reply_to_invite_as_guest", { _token: link, _name: "Ola", _status: "confirmed" });
    expect(guest.status).toBe(200);
  });

  it("nobody can vote once the closing day has passed, and still nobody is going", async () => {
    const reply = await make({ title: "Deadline test plan", date: "2027-07-01", poll: { ideas: ["Sushi", "Tacos"], deadline: day(1) } });
    const id = reply.id;
    const token = await linkOf(id);
    expect((await call(g, "POST", `/invites/${token}/join`, {})).data).toMatchObject({ joined: true });
    const idea = (await detail(g, id)).ideas[0]?.id;
    expect((await call(g, "POST", `/plans/${id}/votes`, { ideaIds: [idea] })).status).toBe(200);

    // The organiser's own plan row: move the deadline into the past.
    expect((await rest(o, "PATCH", `events?id=eq.${id}`, { poll_deadline: day(-3) })).status).toBeLessThan(300);
    const closed = await detail(g, id);
    expect(closed.poll).toMatchObject({ closed: true, status: "open" });
    expect((await call(g, "POST", `/plans/${id}/votes`, { ideaIds: [closed.ideas[1]?.id] })).status).toBe(409);
    expect((await call(g, "POST", `/plans/${id}/rsvp`, { status: "confirmed" })).status).toBe(409);
    const late = await rest(null, "POST", "rpc/send_invite_poll_votes", { _token: token, _name: "Late Lee", _what_ids: [idea] });
    expect(JSON.stringify(late.data)).toMatch(/Voting has closed/);
    // The vote cast in time still counts, and the organiser can still set the plan.
    expect((await detail(o, id)).ideas.map((i) => i.yesCount)).toEqual([1, 0]);
    expect((await call(o, "POST", `/plans/${id}/set`, { ideaId: idea })).status).toBe(200);
    expect((await detail(o, id)).plan.pollStatus).toBe("set");
  });

  it("a plan without a poll behaves as before: joining by link is going, and answers save", async () => {
    const reply = await make({ title: "Plain plan", date: "2027-08-01" });
    const id = reply.id;
    expect((await detail(o, id)).plan.pollStatus).toBeNull();
    const token = await linkOf(id);
    expect((await call(g, "POST", `/invites/${token}`, { status: "confirmed" })).status).toBe(200);
    expect((await detail(g, id)).plan.myStatus).toBe("confirmed");
    expect((await rest(null, "POST", "rpc/reply_to_invite_as_guest", { _token: token, _name: "Pat", _status: "confirmed" })).status).toBe(200);
    expect((await detail(o, id)).outsideGuests).toEqual([expect.objectContaining({ name: "Pat", going: true })]);
    expect((await call(g, "POST", `/plans/${id}/rsvp`, { status: "declined" })).status).toBe(200);

    // An idea suggested on a plan without a poll doesn't open a poll or block the answer.
    const idea = await rest(o, "POST", "event_what_options", { event_id: id, title: "Just an idea", suggested_by: userIdOf(o) });
    expect(idea.status).toBeLessThan(300);
    const plan = await detail(g, id);
    expect(plan.plan.pollStatus).toBeNull();
    expect((await call(g, "POST", `/plans/${id}/rsvp`, { status: "confirmed" })).status).toBe(200);
    expect((await call(o, "PATCH", `/plans/${id}`, { date: "2027-08-02" })).status).toBe(200);
  });

  it("an older, one-question-at-a-time poll still works for plans without the poll status", async () => {
    const made1 = await rest(o, "POST", "events?select=id", { title: "Older poll", created_by: userIdOf(o), date_confirmed: false });
    expect(made1.status).toBeLessThan(300);
    const insert = await fetch(`${db}/rest/v1/events?select=id&title=eq.Older%20poll&created_by=eq.${userIdOf(o)}&order=created_at.desc&limit=1`, {
      headers: { Authorization: `Bearer ${o}`, apikey: key ?? "" },
    });
    const id = ((await insert.json()) as { id: string }[])[0]?.id ?? "";
    made.push(id);
    expect((await rest(o, "POST", "event_date_options", [{ event_id: id, proposed_date: "2027-09-01" }, { event_id: id, proposed_date: "2027-09-02" }])).status).toBeLessThan(300);
    const token = await linkOf(id);
    // Joining is going, as before, and a vote is a single tap.
    expect((await call(g, "POST", `/invites/${token}`, { status: "confirmed" })).status).toBe(200);
    const plan = await detail(g, id);
    expect(plan.plan).toMatchObject({ myStatus: "confirmed", pollStatus: null });
    expect((await call(g, "POST", `/date-options/${plan.dateOptions[0]?.id}/vote`, { vote: "yes" })).status).toBe(200);
    expect((await detail(o, id)).dateOptions.map((d) => d.yesCount)).toEqual([1, 0]);
    expect((await call(o, "POST", `/plans/${id}/confirm-date`, { optionId: plan.dateOptions[0]?.id })).status).toBe(200);
    expect((await detail(o, id)).plan).toMatchObject({ date: "2027-09-01", dateConfirmed: true, pollStatus: null });
  });

  it("an option can only be added to a question the poll asks; Home's details come with the plan list", async () => {
    // A vote on the day only, with friends allowed to add options.
    const dayOnly = await make({ title: "Day only", poll: { dates: [{ date: "2027-10-02" }, { date: "2027-10-03" }], guestsCanAdd: true } });
    expect(dayOnly.status).toBe(200);
    expect((await call(g, "POST", `/invites/${await linkOf(dayOnly.id)}/join`, {})).status).toBe(200);
    for (const who of [o, g]) {
      expect(await call(who, "POST", `/plans/${dayOnly.id}/poll-options`, { kind: "idea", title: "Bowling" })).toMatchObject({ status: 409, data: { error: "What to do isn't being voted on." } });
      expect(await call(who, "POST", `/plans/${dayOnly.id}/poll-options`, { kind: "time", time: "19:00" })).toMatchObject({ status: 409, data: { error: "The time isn't being voted on." } });
    }
    expect((await call(g, "POST", `/plans/${dayOnly.id}/poll-options`, { kind: "day", date: "2027-10-04" })).status).toBe(200);
    expect((await detail(o, dayOnly.id)).ideas).toEqual([]);

    // A vote on what to do only, on a fixed day.
    const ideaOnly = await make({ title: "Idea only", date: "2027-10-09", poll: { ideas: ["A", "B"] } });
    expect(await call(o, "POST", `/plans/${ideaOnly.id}/poll-options`, { kind: "day", date: "2027-10-10" })).toMatchObject({ status: 409, data: { error: "The day isn't being voted on." } });
    expect((await call(o, "POST", `/plans/${ideaOnly.id}/poll-options`, { kind: "time", time: "19:00" })).status).toBe(409);
    expect((await call(o, "POST", `/plans/${ideaOnly.id}/poll-options`, { kind: "idea", title: "C" })).status).toBe(200);

    // The plan list names the organiser, and tells only the organiser how far the vote is.
    type Listed = { id: string; organizerName?: string; pollVotedCount?: number; pollPeopleCount?: number; pollEveryoneVoted?: boolean };
    const listed = async (who: string, id: string) =>
      ((await call(who, "GET", "/plans", { from: "2027-01-01" })).data as { plans: Listed[] }).plans.find((p) => p.id === id);
    const before = await listed(o, dayOnly.id);
    expect(before).toMatchObject({ pollVotedCount: 0, pollPeopleCount: 1, pollEveryoneVoted: false });
    expect(typeof before?.organizerName).toBe("string");
    const asGuest = await listed(g, dayOnly.id);
    expect(asGuest?.organizerName).toBe(before?.organizerName);
    expect(asGuest?.pollVotedCount).toBeUndefined();
    expect((await call(g, "POST", `/plans/${dayOnly.id}/votes`, { dayIds: [] })).status).toBe(200);
    expect(await listed(o, dayOnly.id)).toMatchObject({ pollVotedCount: 1, pollPeopleCount: 1, pollEveryoneVoted: true });
    // Nobody invited: never "everyone has voted".
    expect(await listed(o, ideaOnly.id)).toMatchObject({ pollEveryoneVoted: false });
    expect(Array.isArray(((await call(o, "GET", "/me")).data as { friendRequests?: unknown }).friendRequests)).toBe(true);
  });

  it("the organiser's vote goes in with the poll, and can be changed until voting closes", async () => {
    const reply = await make({
      title: "Organiser votes first",
      poll: { ...POLL, ideasPickOne: false, deadline: day(2), myVotes: { dates: [1], times: [], ideas: [0, 1] } },
    });
    expect(reply.status).toBe(200);
    expect(reply.data).toMatchObject({ pollStatus: "open", pollVoted: true });
    const plan = await detail(o, reply.id);
    expect(plan.poll).toMatchObject({ iVoted: true, votedCount: 1 });
    // The second day, "none of these" for the time, both ideas.
    expect(plan.dateOptions.map((d) => [d.date, d.myVote, d.yesCount])).toEqual([["2027-06-12", null, 0], ["2027-06-18", "yes", 1]]);
    expect(plan.timeOptions.map((t) => t.yesCount)).toEqual([0, 0]);
    expect(plan.ideas.map((i) => [i.title, i.yesCount])).toEqual([["Bowling", 1], ["Pizza night", 1]]);
    // A vote is not an answer: the plan list shows it voted, and it never asks the organiser to vote again.
    const listed = ((await call(o, "GET", "/plans", { from: "2027-01-01" })).data as { plans: { id: string; pollVoted?: boolean }[] }).plans.find((p) => p.id === reply.id);
    expect(listed?.pollVoted).toBe(true);

    // Changing the vote replaces it, and still counts once.
    const first = plan.dateOptions[0]?.id ?? "";
    expect((await call(o, "POST", `/plans/${reply.id}/votes`, { dateIds: [first], timeIds: [], ideaIds: [] })).status).toBe(200);
    const changed = await detail(o, reply.id);
    expect(changed.dateOptions.map((d) => d.yesCount)).toEqual([1, 0]);
    expect(changed.ideas.map((i) => i.yesCount)).toEqual([0, 0]);
    expect(changed.poll).toMatchObject({ iVoted: true, votedCount: 1 });

    // Without a vote sent along, as older app versions do, the organiser has not voted yet.
    const old = await make({ title: "No vote sent", poll: { ...POLL, deadline: day(2) } });
    expect(old.data).toMatchObject({ pollVoted: false });
    expect((await detail(o, old.id)).poll).toMatchObject({ iVoted: false, votedCount: 0 });
  });

  it("removing the only option someone chose opens that question for them again, not \"none of these\"", async () => {
    const made = await make({ title: "Option removed", date: "2027-06-12", poll: { ideas: ["Sauna", "Art cafe", "Museum"], deadline: day(2) } });
    expect(made.status).toBe(200);
    const token = await linkOf(made.id);
    expect((await call(g, "POST", `/invites/${token}/join`, { token, status: "pending" })).status).toBe(200);
    const sauna = (await detail(g, made.id)).ideas.find((i) => i.title === "Sauna")?.id;
    expect((await call(g, "POST", `/plans/${made.id}/votes`, { ideaIds: [sauna], answered: ["idea"] })).status).toBe(200);
    const sent = await rest(null, "POST", "rpc/send_invite_poll_answers", { _token: token, _name: "Remaz", _what_ids: [sauna], _answered: ["what"] });
    expect(sent.status).toBe(200);
    type More = { myMissing?: string[]; partialCount?: number; votedCount?: number; noneCounts?: Record<string, number>; partialVoters?: { name: string; missing: string[] }[] };
    expect((await detail(o, made.id)).poll as More).toMatchObject({ votedCount: 2, partialCount: 0, partialVoters: [] });

    expect((await call(o, "DELETE", `/plans/${made.id}/poll-options`, { kind: "idea", optionId: sauna })).status).toBe(200);
    const after = (await detail(o, made.id)).poll as More;
    // Both still count as having voted, with the question open again; nobody said "none of these".
    expect(after).toMatchObject({ votedCount: 2, partialCount: 2, noneCounts: { idea: 0 } });
    expect(after.partialVoters?.map((v) => v.missing)).toEqual([["idea"], ["idea"]]);
    expect(after.partialVoters?.map((v) => v.name)).toContain("Remaz");
    expect(((await detail(g, made.id)).poll as More).myMissing).toEqual(["idea"]);
    const mine = (await rest(null, "POST", "rpc/get_invite_polls", { _token: token, _guest_key: sent.data })).data as { me: { missing: string[] } };
    expect(mine.me.missing).toEqual(["what"]);
  });

  it("guests can't read a plan's link any more; organisers can", async () => {
    const read = await rest(g, "GET", `event_invite_links?select=token&event_id=eq.${planId}`);
    expect(read.status === 200 ? (read.data as unknown[]).length : 0).toBe(0);
    expect(((await rest(o, "GET", `event_invite_links?select=token&event_id=eq.${planId}`)).data as unknown[]).length).toBe(1);
  });
});
