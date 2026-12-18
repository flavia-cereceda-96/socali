import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/reports")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "reportContent",
        summary: "Reports a person or something they posted to the review team and hides it from the caller.",
        input: z.object({
          contentType: z.enum(["profile", "event_comment", "event_photo", "event", "group"]),
          contentId: z.uuid(),
          authorId: z.uuid(),
          reason: z.enum(["harassment", "inappropriate", "spam", "other"]),
          details: z.string().trim().max(1000).optional(),
        }),
        output: z.object({ ok: z.literal(true) }),
        handler: async ({ input, supabase, userId }) => {
          if (input.authorId === userId) throw apiError(400, "You can't report yourself");
          const { error } = await supabase.from("user_reports").insert({
            reporter_id: userId,
            reported_user_id: input.authorId,
            content_type: input.contentType,
            content_id: input.contentId,
            reason: input.reason,
            details: input.details ?? "",
          });
          if (error) throw error;
          return { ok: true as const };
        },
      }),
    ),
  },
});
