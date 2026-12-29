// Live checks of plan links against a running server, with two throwaway accounts. They run only when both
// accounts' tokens are given, and they create, change and delete only the one plan they make themselves.
import { afterAll, describe, expect, it } from "vitest";

const api = process.env["PLAN_LINK_TEST_API"];
const organiser = process.env["PLAN_LINK_TEST_ORGANISER_TOKEN"];
const other = process.env["PLAN_LINK_TEST_OTHER_TOKEN"];
const db = process.env["VITE_SUPABASE_URL"];
const key = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
const enabled = !!api && !!organiser && !!other && !!db && !!key;

type Reply = { status: number; data: unknown };

async function call(
  token: string,
  method: string,
  path: string,
  input?: Record<string, unknown>,
): Promise<Reply> {
  const query =
    input && (method === "GET" || method === "DELETE")
      ? `?input=${encodeURIComponent(JSON.stringify(input))}`
      : "";
  const response = await fetch(`${api}/api/public${path}${query}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "API-Version": "1",
    },
    ...(input && method !== "GET" && method !== "DELETE"
      ? { body: JSON.stringify(input) }
      : {}),
  });
  const text = await response.text();
  return { status: response.status, data: text ? JSON.parse(text) : null };
}

async function rest(
  token: string | null,
  method: string,
  path: string,
  body?: unknown,
): Promise<Reply> {
  const response = await fetch(`${db}/rest/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token ?? key}`,
      apikey: key ?? "",
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  return { status: response.status, data: text ? JSON.parse(text) : null };
}

const userIdOf = (token: string): string =>
  (
    JSON.parse(
      Buffer.from(token.split(".")[1] ?? "", "base64url").toString(),
    ) as { sub: string }
  ).sub;
const tokenOf = (url: string): string => url.split("/").pop() ?? "";
const urlOf = (reply: Reply): string | null =>
  (reply.data as { url: string | null }).url;
const join = (token: string, link: string) =>
  rest(token, "POST", "rpc/join_event_via_invite", {
    _token: link,
    _status: "confirmed",
  });
const details = (link: string) =>
  rest(null, "POST", "rpc/get_invite_details", { _token: link });

describe.skipIf(!enabled)("live plan links", () => {
  const a = organiser ?? "";
  const b = other ?? "";
  const aId = enabled ? userIdOf(a) : "";
  const bId = enabled ? userIdOf(b) : "";
  let planId = "";
  let firstLink = "";

  afterAll(async () => {
    if (!enabled) return;
    await rest(
      a,
      "DELETE",
      `user_blocks?blocker_id=eq.${aId}&blocked_user_id=eq.${bId}`,
    );
    await rest(
      b,
      "DELETE",
      `user_blocks?blocker_id=eq.${bId}&blocked_user_id=eq.${aId}`,
    );
    if (planId) await call(a, "DELETE", `/plans/${planId}`);
  });

  it("starts with no link, and only the organiser can ask", async () => {
    const made = await call(a, "POST", "/plans", {
      title: "Plan link check",
      date: "2027-06-12",
    });
    expect(made.status).toBe(200);
    planId = (made.data as { id: string }).id;
    expect(urlOf(await call(a, "GET", `/plans/${planId}/link`))).toBeNull();
    // Someone who is not on the plan learns nothing about it.
    expect((await call(b, "GET", `/plans/${planId}/link`)).status).toBe(404);
    expect((await call(b, "POST", `/plans/${planId}/link`)).status).toBe(404);
  });

  it("gives the same link to two requests at once, and again later", async () => {
    const [one, two] = await Promise.all([
      call(a, "POST", `/plans/${planId}/link`),
      call(a, "POST", `/plans/${planId}/link`),
    ]);
    expect(one.status).toBe(200);
    expect(two.status).toBe(200);
    firstLink = urlOf(one) ?? "";
    expect(firstLink).toMatch(/^https:\/\/.+\/invite\/event\/[0-9a-f-]{36}$/);
    expect(urlOf(two)).toBe(firstLink);
    expect(urlOf(await call(a, "POST", `/plans/${planId}/link`))).toBe(
      firstLink,
    );
    expect(urlOf(await call(a, "GET", `/plans/${planId}/link`))).toBe(
      firstLink,
    );
  });

  it("shows the invite page a count of people going and no names", async () => {
    const info = await details(tokenOf(firstLink));
    const row = (info.data as Record<string, unknown>[])[0] ?? {};
    expect(row["event_id"]).toBe(planId);
    expect(row["going_count"]).toBe(1);
    expect(row["date_confirmed"]).toBe(true);
    expect(
      Object.keys(row).some((name) => /guest|participant|names/.test(name)),
    ).toBe(false);
  });

  it("lets someone join by the link, and still keeps the link from that guest", async () => {
    const joined = await join(b, tokenOf(firstLink));
    expect(joined.status).toBe(200);
    expect(joined.data).toBe(planId);
    expect((await call(b, "GET", `/plans/${planId}/link`)).status).toBe(403);
    expect((await call(b, "POST", `/plans/${planId}/link`)).status).toBe(403);
    expect((await call(b, "DELETE", `/plans/${planId}/link`)).status).toBe(403);
    const plan = await call(b, "GET", `/plans/${planId}`);
    expect(plan.status).toBe(200);
    expect(JSON.stringify(plan.data)).not.toContain(tokenOf(firstLink));
    // The guest's refused attempt to turn it off left the link working.
    expect(urlOf(await call(a, "GET", `/plans/${planId}/link`))).toBe(
      firstLink,
    );
  });

  it("lets only organisers remove a guest, and never the organiser", async () => {
    expect(
      (await call(b, "DELETE", `/plans/${planId}/guests`, { userId: aId }))
        .status,
    ).toBe(403);
    expect(
      (await call(b, "DELETE", `/plans/${planId}/guests`, { userId: bId }))
        .status,
    ).toBe(403);
    expect(
      (await call(a, "DELETE", `/plans/${planId}/guests`, { userId: aId }))
        .status,
    ).toBe(400);
    expect(
      (await call(a, "DELETE", `/plans/${planId}/guests`, { userId: bId }))
        .status,
    ).toBe(200);
    const plan = await call(a, "GET", `/plans/${planId}`);
    const guests = (
      plan.data as { guests: { person: { userId: string } }[] }
    ).guests.map((g) => g.person.userId);
    expect(guests).not.toContain(bId);
    expect(
      (await call(a, "DELETE", `/plans/${planId}/guests`, { userId: bId }))
        .status,
    ).toBe(404);
  });

  it("kills the old link when it is turned off, and makes a new one after", async () => {
    expect((await call(a, "DELETE", `/plans/${planId}/link`)).status).toBe(200);
    expect(urlOf(await call(a, "GET", `/plans/${planId}/link`))).toBeNull();
    expect((await details(tokenOf(firstLink))).data).toEqual([]);
    const refused = await join(b, tokenOf(firstLink));
    expect(refused.status).toBe(400);
    const next = urlOf(await call(a, "POST", `/plans/${planId}/link`)) ?? "";
    expect(next).not.toBe(firstLink);
    expect((await details(tokenOf(firstLink))).data).toEqual([]);
    firstLink = next;
  });

  it("refuses someone the organiser blocked, and someone who blocked the organiser", async () => {
    expect(
      (
        await rest(a, "POST", "user_blocks", {
          blocker_id: aId,
          blocked_user_id: bId,
        })
      ).status,
    ).toBe(201);
    const blocked = await join(b, tokenOf(firstLink));
    expect(blocked.status).toBe(400);
    expect((blocked.data as { message: string }).message).toBe(
      "This invite isn't available.",
    );
    await rest(
      a,
      "DELETE",
      `user_blocks?blocker_id=eq.${aId}&blocked_user_id=eq.${bId}`,
    );

    expect(
      (
        await rest(b, "POST", "user_blocks", {
          blocker_id: bId,
          blocked_user_id: aId,
        })
      ).status,
    ).toBe(201);
    const blocking = await join(b, tokenOf(firstLink));
    expect(blocking.status).toBe(400);
    expect((blocking.data as { message: string }).message).toBe(
      "This invite isn't available.",
    );
    await rest(
      b,
      "DELETE",
      `user_blocks?blocker_id=eq.${bId}&blocked_user_id=eq.${aId}`,
    );

    // With no block either way, joining works as before.
    const joined = await join(b, tokenOf(firstLink));
    expect(joined.status).toBe(200);
    expect(joined.data).toBe(planId);
  });
});
