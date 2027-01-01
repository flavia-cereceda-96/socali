import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiHandlers } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/unavailable/$id")({
  server: {
    handlers: apiHandlers(
      apiDelete({
        name: "deleteUnavailable",
        summary: "Removes one of the caller's unavailable blocks, so that time is free again.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          const { data, error } = await supabase
            .from("unavailable_blocks")
            .delete()
            .eq("id", input.id)
            .eq("user_id", userId)
            .select("id");
          if (error) throw error;
          if (!data || data.length === 0) throw apiError(404, "Block not found");
          return { id: input.id };
        },
      }),
    ),
  },
});
