import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiHandlers, apiPatch } from "@/lib/api-route";
import { CalendarShareState } from "@/lib/api-schemas/calendar-share";

export const Route = createFileRoute("/api/public/calendar-shares/$id")({
  server: {
    handlers: apiHandlers(
      apiPatch({
        name: "acceptCalendarShare",
        summary: "Accepts a friend's request to share calendars; `id` is that friend's user id.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ state: CalendarShareState }),
        handler: async ({ input, supabase, userId }) => {
          const { data, error } = await supabase
            .from("calendar_shares")
            .update({ status: "accepted" })
            .eq("requester_id", input.id)
            .eq("recipient_id", userId)
            .eq("status", "pending")
            .select("id");
          if (error) throw error;
          if (!data || data.length === 0) throw apiError(404, "No request from this person");
          return { state: "sharing" as const };
        },
      }),
      apiDelete({
        name: "endCalendarShare",
        summary:
          "Stops sharing calendars with a person, declines their request or withdraws the caller's own; `id` is that person's user id.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ state: CalendarShareState }),
        handler: async ({ input, supabase, userId }) => {
          const { error } = await supabase
            .from("calendar_shares")
            .delete()
            .or(
              `and(requester_id.eq.${userId},recipient_id.eq.${input.id}),and(requester_id.eq.${input.id},recipient_id.eq.${userId})`,
            );
          if (error) throw error;
          return { state: "none" as const };
        },
      }),
    ),
  },
});
