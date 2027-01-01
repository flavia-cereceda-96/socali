import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";

import { readInvitePreview } from "@/lib/invite.server";

/** The title, line and picture a chat app shows for a plan link; null when the link doesn't work. */
export const getInvitePreview = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z.object({ token: z.string() }).parse(input),
  )
  .handler(async ({ data }) => {
    const request = getRequest();
    const url = new URL(request.url);
    // Behind the sandbox's localhost rewrite the public host arrives in a header; elsewhere the address is the truth.
    const sandboxHost =
      url.hostname === "localhost"
        ? request.headers.get("x-forwarded-host")
        : null;
    const origin = sandboxHost ? `https://${sandboxHost}` : url.origin;
    try {
      return await readInvitePreview(data.token, origin);
    } catch (error) {
      console.error("getInvitePreview failed", error);
      return null;
    }
  });
