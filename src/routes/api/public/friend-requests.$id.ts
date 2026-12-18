import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/friend-requests/$id")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "respondToFriendRequest",
        summary: "Accepts or declines a friend request sent to the caller.",
        input: z.object({ id: z.uuid(), accept: z.boolean() }),
        output: z.object({ id: z.uuid(), accepted: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          const { data, error } = await supabase
            .from("friends")
            .update({ status: input.accept ? "accepted" : "declined" })
            .eq("id", input.id)
            .eq("friend_id", userId)
            .eq("status", "pending")
            .select("id");
          if (error) throw error;
          if (!data || data.length === 0) throw apiError(404, "Friend request not found");
          return { id: input.id, accepted: input.accept };
        },
      }),
    ),
  },
});
