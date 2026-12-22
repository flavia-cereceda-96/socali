import { describe, expect, test } from "bun:test";

import { afterFailedLink, parseAuthLink } from "./auth-link";

const app = "p437aa7d002a1413ba0ad9ce0f8a8fbfe://oauth-callback";

describe("the link in an account email", () => {
  test("signs the person in when it comes back with a session", () => {
    expect(parseAuthLink(`${app}#access_token=aaa&expires_in=3600&refresh_token=bbb&token_type=bearer&type=signup`)).toEqual({
      kind: "session",
      accessToken: "aaa",
      refreshToken: "bbb",
      recovery: false,
    });
  });

  test("leads to choosing a new password when it is a reset email", () => {
    expect(parseAuthLink(`${app}#access_token=aaa&refresh_token=bbb&type=recovery`)).toMatchObject({ kind: "session", recovery: true });
  });

  test("accepts a one-time code instead of a session", () => {
    expect(parseAuthLink(`${app}?code=abc123`)).toEqual({ kind: "code", code: "abc123", recovery: false });
  });

  test("reports a used or expired link", () => {
    expect(parseAuthLink(`${app}#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid`)).toEqual({ kind: "failed" });
  });

  test("ignores every other link into the app", () => {
    expect(parseAuthLink("p437aa7d002a1413ba0ad9ce0f8a8fbfe://plan/123?code=abc")).toBeNull();
    expect(parseAuthLink(app)).toBeNull();
    expect(parseAuthLink(null)).toBeNull();
  });
});

describe("an email link that was already used or has expired", () => {
  test("lets someone who is already signed in carry on", () => {
    expect(afterFailedLink(true, false)).toBe("continue");
    expect(afterFailedLink(true, true)).toBe("continue");
  });

  test("signs in with the email and password just typed on the sign-up form", () => {
    expect(afterFailedLink(false, true)).toBe("sign-in");
  });

  test("asks the person to log in when there is nothing to sign in with", () => {
    expect(afterFailedLink(false, false)).toBe("ask-to-log-in");
  });
});
