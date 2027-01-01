// Live checks of unavailable time and friends' busy hours against a running server, with two throwaway accounts.
// They run only when both accounts' tokens are given, and they remove everything they make.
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

type Busy = { friends: { userId: string; busy: { date: string; start: string | null; end: string | null }[] }[] };
const DAY = "2027-09-14";
const NEXT = "2027-09-15";

describe.skipIf(!enabled)("live unavailable time and busy hours", () => {
  const o = owner ?? "";
  const f = friend ?? "";
  const ownerId = enabled ? userIdOf(o) : "";
  const friendId = enabled ? userIdOf(f) : "";
  const blocks: string[] = [];
  let planId = "";
  let friends = false;

  const busyHours = async () =>
    (await call(f, "GET", "/friends/busy-hours", { friendIds: [ownerId], from: DAY, to: NEXT })) as Reply & { data: Busy };

  afterAll(async () => {
    for (const id of blocks) await call(o, "DELETE", `/unavailable/${id}`, { id });
    if (planId) await call(o, "DELETE", `/plans/${planId}`, {});
    if (friends) await call(o, "DELETE", `/people/${friendId}`, { id: friendId });
  });

  it("saves a whole day or hours with a private label, and refuses hours that end before they start", async () => {
    const hours = await call(o, "POST", "/unavailable", { date: DAY, start: "09:00", end: "12:00", label: "Secret label" });
    expect(hours.status).toBe(200);
    expect(hours.data).toMatchObject({ date: DAY, start: "09:00", end: "12:00", label: "Secret label" });
    blocks.push((hours.data as { id: string }).id);

    const whole = await call(o, "POST", "/unavailable", { date: NEXT });
    expect(whole.status).toBe(200);
    expect(whole.data).toMatchObject({ date: NEXT, start: null, end: null, label: null });
    blocks.push((whole.data as { id: string }).id);

    expect((await call(o, "POST", "/unavailable", { date: DAY, start: "12:00", end: "09:00" })).status).toBe(400);
    expect((await call(o, "POST", "/unavailable", { date: DAY, start: "12:00" })).status).toBe(400);

    const mine = await call(o, "GET", "/unavailable", { from: DAY, to: NEXT });
    expect((mine.data as { blocks: { id: string }[] }).blocks.map((b) => b.id).sort()).toEqual([...blocks].sort());
  });

  it("someone who is not a friend learns nothing", async () => {
    const plan = await call(o, "POST", "/plans", { title: "Secret lunch", date: DAY, time: "13:00", endTime: "14:30" });
    expect(plan.status).toBe(200);
    planId = (plan.data as { id: string }).id;

    const reply = await busyHours();
    expect(reply.status).toBe(200);
    expect(reply.data.friends).toEqual([{ userId: ownerId, busy: [] }]);
  });

  it("nobody else can read, list or remove a person's blocks", async () => {
    const theirs = await call(f, "GET", "/unavailable", { from: DAY, to: NEXT });
    expect((theirs.data as { blocks: unknown[] }).blocks).toEqual([]);
    expect((await call(f, "DELETE", `/unavailable/${blocks[0]}`, { id: blocks[0] ?? "" })).status).toBe(404);
    const direct = await fetch(`${db}/rest/v1/unavailable_blocks?select=*`, {
      headers: { Authorization: `Bearer ${f}`, apikey: key ?? "" },
    });
    expect(await direct.json()).toEqual([]);
  });

  it("a friend sees only the busy hours: the plan's, the block's, and the whole day, never what they are", async () => {
    // A request left over from an earlier run is answered like a new one.
    const asked = await call(o, "POST", "/friends", { userId: friendId });
    expect([200, 409]).toContain(asked.status);
    friends = true;
    const waiting = (await call(f, "GET", "/friends")).data as { requests: { id: string; from: { userId: string } }[] };
    const request = waiting.requests.find((r) => r.from.userId === ownerId);
    expect(request).toBeDefined();
    const accepted = await call(f, "POST", `/friend-requests/${request?.id}`, { id: request?.id ?? "", accept: true });
    expect(accepted.status).toBe(200);

    const reply = await busyHours();
    expect(reply.data.friends[0]?.busy).toEqual([
      { date: DAY, start: "09:00", end: "12:00" },
      { date: DAY, start: "13:00", end: "14:30" },
      { date: NEXT, start: null, end: null },
    ]);
    expect(reply.text).not.toContain("Secret");

    // The older day-only answer counts the plan's day and the whole day that was blocked.
    const days = await call(f, "GET", "/friends/busy-days", { friendIds: [ownerId], from: DAY, to: NEXT });
    expect((days.data as { friends: { days: string[] }[] }).friends[0]?.days).toEqual([DAY, NEXT]);
  });

  it("freeing the time again makes the friend free", async () => {
    for (const id of blocks.splice(0)) expect((await call(o, "DELETE", `/unavailable/${id}`, { id })).status).toBe(200);
    const reply = await busyHours();
    expect(reply.data.friends[0]?.busy).toEqual([{ date: DAY, start: "13:00", end: "14:30" }]);
  });
});
