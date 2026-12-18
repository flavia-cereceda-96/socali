import { describe, expect, it } from "vitest";

import { apnsJwt, isApnsToken, sendApns } from "../../supabase/functions/_shared/apns";

const HEX = "a1b2c3d4".repeat(8);
const message = { token: HEX, jwt: "jwt", topic: "com.socialcali.mobile", title: "C A L I", body: "Theo invited you to Brunch", threadId: "event:1", collapseId: "abc", data: { path: "/event/1" } };
const reply = (status: number, reason?: string) => new Response(reason ? JSON.stringify({ reason }) : null, { status });

describe("iPhone push delivery", () => {
  it("tells Apple device tokens from Firebase ones", () => {
    expect(isApnsToken(HEX)).toBe(true);
    expect(isApnsToken("dGVzdA:APA91bHun4MxP5egoKMwt2KZFBaFUH-1RYqx")).toBe(false);
  });

  it("signs a provider token Apple can verify with the key's public half", async () => {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const der = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
    const p8 = `-----BEGIN PRIVATE KEY-----\\n${btoa(String.fromCharCode(...der))}\\n-----END PRIVATE KEY-----`;
    const [head, claims, signature] = (await apnsJwt(p8, "KEY123", "TEAM456", 1_800_000_000)).split(".") as [string, string, string];
    const decode = (part: string) => Uint8Array.from(atob(part.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    expect(JSON.parse(new TextDecoder().decode(decode(head)))).toEqual({ alg: "ES256", kid: "KEY123" });
    expect(JSON.parse(new TextDecoder().decode(decode(claims)))).toEqual({ iss: "TEAM456", iat: 1_800_000_000 });
    const valid = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pair.publicKey, decode(signature), new TextEncoder().encode(`${head}.${claims}`));
    expect(valid).toBe(true);
  });

  it("sends the alert with where a tap should lead", async () => {
    const calls: { url: string; body: unknown }[] = [];
    const result = await sendApns(message, (async (url: string, init: RequestInit) => { calls.push({ url, body: JSON.parse(String(init.body)) }); return reply(200); }) as typeof fetch);
    expect(result.ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(`https://api.push.apple.com/3/device/${HEX}`);
    expect(calls[0]?.body).toMatchObject({ aps: { alert: { title: "C A L I", body: "Theo invited you to Brunch" } }, path: "/event/1" });
  });

  it("tries the development service for a phone the main one does not know", async () => {
    const urls: string[] = [];
    const result = await sendApns(message, (async (url: string) => { urls.push(url); return urls.length === 1 ? reply(400, "BadDeviceToken") : reply(200); }) as typeof fetch);
    expect(result.ok).toBe(true);
    expect(urls[1]).toContain("api.sandbox.push.apple.com");
  });

  it("marks a phone that removed the app as gone, and keeps one Apple is only throttling", async () => {
    expect((await sendApns(message, (async () => reply(410, "Unregistered")) as typeof fetch)).gone).toBe(true);
    const busy = await sendApns(message, (async () => reply(429, "TooManyRequests")) as typeof fetch);
    expect(busy).toMatchObject({ ok: false, gone: false, status: 429 });
  });
});
