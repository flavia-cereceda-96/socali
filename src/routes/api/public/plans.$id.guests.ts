import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiHandlers } from "@/lib/api-route";
import { removalRefusal } from "@/lib/api-schemas/plan-link";
import { requirePlanManager } from "@/lib/plan-link.server";

export const Route = createFileRoute("/api/public/plans/$id/guests")({
  server: {
    handlers: apiHandlers(
      apiDelete({
        name: "removePlanGuest",
        summary:
          "Takes a guest off a plan. Organisers only; the organiser and co-organisers can't be removed.",
        input: z.object({ id: z.uuid(), userId: z.uuid() }),
        output: z.object({ ok: z.literal(true) }),
        handler: async ({ input, supabase, userId }) => {
          const plan = await requirePlanManager(supabase, input.id, userId);
          const { data: target, error: targetError } = await supabase
            .from("event_participants")
            .select("role")
            .eq("event_id", input.id)
            .eq("user_id", input.userId)
            .maybeSingle();
          if (targetError) throw targetError;
          const refusal = removalRefusal(plan, {
            userId: input.userId,
            role: target?.role,
          });
          if (refusal === "organiser")
            throw apiError(400, "The organiser can't be removed");
          if (refusal === "co-organiser")
            throw apiError(403, "Co-organisers can't be removed");
          if (refusal === "not-on-plan")
            throw apiError(404, "That person is not on the plan");
          const { error } = await supabase
            .from("event_participants")
            .delete()
            .eq("event_id", input.id)
            .eq("user_id", input.userId)
            .neq("role", "co-admin");
          if (error) throw error;
          return { ok: true as const };
        },
      }),
    ),
  },
});
