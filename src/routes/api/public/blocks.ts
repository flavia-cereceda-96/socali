import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/blocks")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listBlocks",
        summary: "The people the caller has blocked, newest first. Their profiles stay hidden, so only the date is given.",
        output: z.object({
          blocks: z.array(z.object({ id: z.uuid(), blockedAt: z.iso.datetime({ offset: true }) })),
        }),
        handler: async ({ supabase, userId }) => {
          const { data, error } = await supabase
            .from("user_blocks")
            .select("id, created_at")
            .eq("blocker_id", userId)
            .order("created_at", { ascending: false })
            .order("id", { ascending: true });
          if (error) throw error;
          return { blocks: (data ?? []).map((b) => ({ id: b.id, blockedAt: new Date(b.created_at).toISOString() })) };
        },
      }),
      apiPost({
        name: "blockPerson",
        summary: "Blocks a person: their profile and everything they post is hidden from the caller.",
        input: z.object({ userId: z.uuid() }),
        output: z.object({ ok: z.literal(true) }),
        handler: async ({ input, supabase, userId }) => {
          if (input.userId === userId) throw apiError(400, "You can't block yourself");
          const { error } = await supabase
            .from("user_blocks")
            .upsert(
              { blocker_id: userId, blocked_user_id: input.userId },
              { onConflict: "blocker_id,blocked_user_id", ignoreDuplicates: true },
            );
          if (error) throw error;
          // Blocking someone also closes a shared calendar with them.
          await supabase
            .from("calendar_shares")
            .delete()
            .or(
              `and(requester_id.eq.${userId},recipient_id.eq.${input.userId}),and(requester_id.eq.${input.userId},recipient_id.eq.${userId})`,
            );
          return { ok: true as const };
        },
      }),
    ),
  },
});
