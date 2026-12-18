import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiHandlers } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/photos/$id")({
  server: {
    handlers: apiHandlers(
      apiDelete({
        name: "deletePlanPhoto",
        summary: "Deletes one of the caller's own photos from a plan.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          const { data: photo, error: findError } = await supabase
            .from("event_photos")
            .select("id, storage_path")
            .eq("id", input.id)
            .eq("user_id", userId)
            .maybeSingle();
          if (findError) throw findError;
          if (!photo) throw apiError(404, "Photo not found");
          await supabase.storage.from("event-photos").remove([photo.storage_path]);
          const { error } = await supabase.from("event_photos").delete().eq("id", input.id);
          if (error) throw error;
          return { id: input.id };
        },
      }),
    ),
  },
});
