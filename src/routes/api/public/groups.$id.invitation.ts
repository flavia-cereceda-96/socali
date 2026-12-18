import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/groups/$id/invitation")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "respondToGroupInvitation",
        summary: "Joins a group the caller was invited to, or turns the invitation down.",
        input: z.object({ id: z.uuid(), accept: z.boolean() }),
        output: z.object({ id: z.uuid(), joined: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          const base = supabase.from("group_members");
          const { data, error } = input.accept
            ? await base
                .update({ membership_status: "accepted" })
                .eq("group_id", input.id)
                .eq("user_id", userId)
                .eq("membership_status", "pending")
                .select("id")
            : await base
                .delete()
                .eq("group_id", input.id)
                .eq("user_id", userId)
                .eq("membership_status", "pending")
                .select("id");
          if (error) throw error;
          if (!data || data.length === 0) throw apiError(404, "Invitation not found");
          // The invitation leaves the caller's unread activity once answered.
          await supabase
            .from("activity_feed")
            .update({ is_read: true })
            .eq("user_id", userId)
            .eq("group_id", input.id)
            .eq("type", "group_invite");
          return { id: input.id, joined: input.accept };
        },
      }),
    ),
  },
});
