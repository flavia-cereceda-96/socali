import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { buildPlans, planHistory } from "@/lib/api-plans.server";
import { apiGet, apiHandlers } from "@/lib/api-route";
import { EVENT_COLUMNS, Plan, type EventRow } from "@/lib/api-schemas/plan";

const PAGE = 30;

export const Route = createFileRoute("/api/public/me/history")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMyPlanHistory",
        summary:
          "How many plans the caller has coming up and how many they went to, with one page of the past ones, most recent first. `today` is the caller's local day.",
        input: z.object({ today: z.iso.date(), offset: z.coerce.number().int().min(0).max(100000).optional() }),
        output: z.object({
          upcomingCount: z.number().int(),
          pastCount: z.number().int(),
          pastPlans: z.array(Plan),
          nextOffset: z.number().int().nullable(),
        }),
        handler: async ({ input, supabase, userId }) => {
          const { upcoming, past } = await planHistory(supabase, userId, input.today);
          const offset = input.offset ?? 0;
          const ids = past.slice(offset, offset + PAGE).map((p) => p.id);
          let pastPlans: z.input<typeof Plan>[] = [];
          if (ids.length > 0) {
            const { data, error } = await supabase.from("events").select(EVENT_COLUMNS).in("id", ids);
            if (error) throw error;
            const plans = await buildPlans(supabase, userId, (data ?? []) as EventRow[]);
            const order = new Map(ids.map((id, i) => [id, i]));
            pastPlans = plans.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
          }
          return {
            upcomingCount: upcoming.length,
            pastCount: past.length,
            pastPlans,
            nextOffset: offset + PAGE < past.length ? offset + PAGE : null,
          };
        },
      }),
    ),
  },
});
