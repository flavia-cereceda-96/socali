import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiHandlers } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/comments/$id")({
  server: {
    handlers: apiHandlers(
      apiDelete({
        name: "deletePlanComment",
        summary: "Deletes one of the caller's own comments.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          const { data, error } = await supabase
            .from("event_comments")
            .delete()
            .eq("id", input.id)
            .eq("user_id", userId)
            .select("id");
          if (error) throw error;
          if (!data || data.length === 0) throw apiError(404, "Comment not found");
          return { id: input.id };
        },
      }),
    ),
  },
});
