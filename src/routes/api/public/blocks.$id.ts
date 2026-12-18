import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiHandlers } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/blocks/$id")({
  server: {
    handlers: apiHandlers(
      apiDelete({
        name: "unblockPerson",
        summary: "Lifts one of the caller's blocks.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          const { data, error } = await supabase
            .from("user_blocks")
            .delete()
            .eq("id", input.id)
            .eq("blocker_id", userId)
            .select("id");
          if (error) throw error;
          if (!data || data.length === 0) throw apiError(404, "Block not found");
          return { id: input.id };
        },
      }),
    ),
  },
});
