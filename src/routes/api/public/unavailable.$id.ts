import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiHandlers } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/unavailable/$id")({
  server: {
    handlers: apiHandlers(
      apiDelete({
        name: "deleteUnavailable",
        summary:
          "Removes one of the caller's unavailable blocks, so that time is free again. With `date`, only that day of a repeating block is freed and the rest stays.",
        input: z.object({ id: z.uuid(), date: z.iso.date().optional() }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          if (input.date) {
            const { data: block, error: readError } = await supabase
              .from("unavailable_blocks")
              .select("id, repeat, skipped_days")
              .eq("id", input.id)
              .eq("user_id", userId)
              .maybeSingle();
            if (readError) throw readError;
            if (!block) throw apiError(404, "Block not found");
            if (block.repeat !== "none") {
              const skipped = [...new Set([...(block.skipped_days ?? []), input.date])].sort();
              const { error: skipError } = await supabase
                .from("unavailable_blocks")
                .update({ skipped_days: skipped })
                .eq("id", input.id)
                .eq("user_id", userId);
              if (skipError) throw skipError;
              return { id: input.id };
            }
          }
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
