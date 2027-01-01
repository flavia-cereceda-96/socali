import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiHandlers } from "@/lib/api-route";
import { requirePlanManager } from "@/lib/plan-link.server";

export const Route = createFileRoute("/api/public/plans/$id/outside-guests")({
  server: {
    handlers: apiHandlers(
      apiDelete({
        name: "removePlanOutsideGuest",
        summary:
          "Takes someone who answered the plan's link without an account off the plan. Organisers only.",
        input: z.object({ id: z.uuid(), guestId: z.uuid() }),
        output: z.object({ ok: z.literal(true) }),
        handler: async ({ input, supabase, userId }) => {
          await requirePlanManager(supabase, input.id, userId);
          // Only a guest of this very plan: the list the database gives back is the plan's own.
          const { data: guests, error: readError } = await supabase.rpc(
            "plan_link_guests",
            { _event_id: input.id },
          );
          if (readError) throw readError;
          if (!(guests ?? []).some((g) => g.id === input.guestId)) {
            throw apiError(404, "That person is not on the plan");
          }
          const { error } = await supabase.rpc("remove_plan_link_guest", {
            _guest_id: input.guestId,
          });
          if (error) throw error;
          return { ok: true as const };
        },
      }),
    ),
  },
});
