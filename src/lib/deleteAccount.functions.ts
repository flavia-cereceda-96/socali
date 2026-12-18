import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { purgeAccount } from "@/lib/deleteAccount.server";
import { getRequestUser } from "@/lib/server-supabase";

const bodySchema = z.object({ confirmation: z.literal("DELETE") }).strict();

/** Permanently deletes the signed-in user's account and everything they made. */
export const deleteAccount = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => bodySchema.parse(input))
  .handler(async (): Promise<{ deleted: true }> => {
    const user = await getRequestUser();
    if (!user) throw new Error("Sign in required");
    await purgeAccount(user.id);
    return { deleted: true };
  });
