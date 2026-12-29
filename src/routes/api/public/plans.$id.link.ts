import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { readPlanLink, requirePlanManager } from "@/lib/plan-link.server";

// The address to share, or null when the plan has no link. Only organisers ever receive it.
const PlanLink = z.object({ url: z.string().nullable() });

export const Route = createFileRoute("/api/public/plans/$id/link")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPlanLink",
        summary:
          "The link that lets anyone join a plan, for its organisers; null when it is turned off.",
        input: z.object({ id: z.uuid() }),
        output: PlanLink,
        handler: async ({ input, supabase, userId }) => {
          await requirePlanManager(supabase, input.id, userId);
          return { url: await readPlanLink(supabase, input.id) };
        },
      }),
      apiPost({
        name: "sharePlanLink",
        summary:
          "Returns the plan's join link, making one when it has none. Organisers only.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ url: z.string() }),
        handler: async ({ input, supabase, userId }) => {
          await requirePlanManager(supabase, input.id, userId);
          const existing = await readPlanLink(supabase, input.id);
          if (existing) return { url: existing };
          // A plan has one link at most: when two requests arrive together, the second one keeps the first one's.
          const { error } = await supabase
            .from("event_invite_links")
            .upsert(
              { event_id: input.id, created_by: userId },
              { onConflict: "event_id", ignoreDuplicates: true },
            );
          if (error) throw error;
          const url = await readPlanLink(supabase, input.id);
          if (!url) throw new Error("sharePlanLink: the link was not saved");
          return { url };
        },
      }),
      apiDelete({
        name: "turnOffPlanLink",
        summary:
          "Deletes the plan's join link, so it stops working. People who joined stay. Organisers only.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ ok: z.literal(true) }),
        handler: async ({ input, supabase, userId }) => {
          await requirePlanManager(supabase, input.id, userId);
          const { error } = await supabase
            .from("event_invite_links")
            .delete()
            .eq("event_id", input.id);
          if (error) throw error;
          return { ok: true as const };
        },
      }),
    ),
  },
});
