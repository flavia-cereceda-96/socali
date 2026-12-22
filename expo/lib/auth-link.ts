/** The one app address the sign-in service is allowed to send people back to. */
export const AUTH_LINK_PATH = "oauth-callback";

export type AuthLink =
  | { kind: "session"; accessToken: string; refreshToken: string; recovery: boolean }
  | { kind: "code"; code: string; recovery: boolean }
  | { kind: "failed" };

function params(part: string | undefined): Record<string, string> {
  const found: Record<string, string> = {};
  for (const pair of (part ?? "").split("&")) {
    const at = pair.indexOf("=");
    if (at < 1) continue;
    try {
      found[pair.slice(0, at)] = decodeURIComponent(pair.slice(at + 1).replace(/\+/g, " "));
    } catch {
      // A value that isn't valid encoding is left out.
    }
  }
  return found;
}

/**
 * Reads the link an account email sends the person back to the app with. Returns null for any other link,
 * and "failed" when the email link was already used or has expired.
 */
export function parseAuthLink(url: string | null | undefined): AuthLink | null {
  if (!url || !url.includes(AUTH_LINK_PATH)) return null;
  const [beforeHash, hash] = url.split("#");
  const found = { ...params(beforeHash.split("?")[1]), ...params(hash) };
  const recovery = found.type === "recovery";
  if (found.access_token && found.refresh_token) {
    return { kind: "session", accessToken: found.access_token, refreshToken: found.refresh_token, recovery };
  }
  if (found.code) return { kind: "code", code: found.code, recovery };
  if (found.error || found.error_code || found.error_description) return { kind: "failed" };
  return null;
}
