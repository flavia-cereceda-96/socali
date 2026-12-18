// Direct delivery to iPhones through Apple's push service. The phone app registers the token iOS gives it, which
// Firebase cannot send to, so these devices skip Firebase. Pure of Deno APIs so the web app's tests can run it.

/** Apple device tokens are plain hex; Firebase registration tokens always carry other characters. */
export const isApnsToken = (token: string) => /^[0-9a-f]{64,200}$/i.test(token);

const b64url = (bytes: Uint8Array | string) => {
  const raw = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  let text = '';
  for (const b of raw) text += String.fromCharCode(b);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** The key file's body, whether it was pasted with real line breaks, escaped ones or none. */
export function p8ToDer(p8: string) {
  const body = p8.replace(/-----[A-Z ]+-----/g, '').replace(/\\n/g, '').replace(/\s+/g, '');
  const raw = atob(body);
  const der = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) der[i] = raw.charCodeAt(i);
  return der;
}

let cached: { jwt: string; key: string; at: number } | undefined;

/** Apple accepts a provider token for an hour and rejects ones refreshed more than every 20 minutes: reuse for 40. */
export async function apnsJwt(p8: string, keyId: string, teamId: string, now = Math.floor(Date.now() / 1000)): Promise<string> {
  const cacheKey = `${keyId}:${teamId}`;
  if (cached && cached.key === cacheKey && now - cached.at < 2400 && now >= cached.at) return cached.jwt;
  const key = await crypto.subtle.importKey('pkcs8', p8ToDer(p8), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = `${b64url(JSON.stringify({ alg: 'ES256', kid: keyId }))}.${b64url(JSON.stringify({ iss: teamId, iat: now }))}`;
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(head)));
  const jwt = `${head}.${b64url(signature)}`;
  cached = { jwt, key: cacheKey, at: now };
  return jwt;
}

export interface ApnsMessage {
  token: string;
  jwt: string;
  topic: string;
  title: string;
  body: string;
  threadId: string;
  collapseId: string;
  data: Record<string, string>;
}
export interface ApnsResult { ok: boolean; status: number; reason: string; /** The device no longer accepts pushes. */ gone: boolean }

const HOSTS = ['https://api.push.apple.com', 'https://api.sandbox.push.apple.com'];

/** Store and TestFlight builds use Apple's main service; a build installed for development only answers on the sandbox. */
export async function sendApns(message: ApnsMessage, fetchImpl: typeof fetch = fetch): Promise<ApnsResult> {
  let last: ApnsResult = { ok: false, status: 0, reason: 'NotSent', gone: false };
  for (const host of HOSTS) {
    const response = await fetchImpl(`${host}/3/device/${message.token}`, {
      method: 'POST',
      headers: {
        authorization: `bearer ${message.jwt}`,
        'apns-topic': message.topic,
        'apns-push-type': 'alert',
        'apns-priority': '10',
        'apns-collapse-id': message.collapseId.slice(0, 64),
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        aps: { alert: { title: message.title, body: message.body }, sound: 'default', 'thread-id': message.threadId },
        ...message.data,
      }),
    });
    if (response.ok) { await response.body?.cancel(); return { ok: true, status: response.status, reason: '', gone: false }; }
    let reason = 'Unknown';
    try { reason = String((await response.json())?.reason ?? reason); } catch { /* no body */ }
    last = { ok: false, status: response.status, reason, gone: response.status === 410 || reason === 'BadDeviceToken' || reason === 'DeviceTokenNotForTopic' };
    // Only a token the main service does not know is worth asking the sandbox about.
    if (reason !== 'BadDeviceToken') return last;
  }
  return last;
}
