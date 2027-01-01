import { inviteShareText, type InviteSummary } from "@/lib/inviteDisplay";
import shareImage from "@/assets/invite-share.jpg.asset.json";

const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type InvitePreview = {
  title: string;
  description: string;
  image: string;
};

/**
 * What a pasted plan link shows in a chat app. Read as a visitor without an account, through the same database
 * function the invite page uses, so it carries a count of who's going and never their names.
 */
export async function readInvitePreview(
  token: string,
  origin: string,
): Promise<InvitePreview | null> {
  // An old or mistyped link is simply not found.
  if (!TOKEN.test(token)) return null;
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return null;
  const response = await fetch(`${url}/rest/v1/rpc/get_invite_details`, {
    method: "POST",
    headers: {
      apikey: key,
      "Content-Type": "application/json",
      // The newer keys are not sign-in tokens; the older ones are sent both ways.
      ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }),
    },
    body: JSON.stringify({ _token: token }),
  });
  if (!response.ok) return null;
  const rows = (await response.json()) as (InviteSummary & {
    cover_image: string | null;
  })[];
  const info = rows[0];
  if (!info) return null;
  const cover = info.cover_image?.startsWith("https://")
    ? info.cover_image
    : null;
  return {
    ...inviteShareText(info),
    image: cover ?? new URL(shareImage.url, origin).toString(),
  };
}
