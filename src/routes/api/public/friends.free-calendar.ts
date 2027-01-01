import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { optionDays } from "@/lib/api-schemas/poll";

const MAX_DAYS = 42;

export const Route = createFileRoute("/api/public/friends/free-calendar")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "countFreeFriendsByDay",
        summary:
          "For each day of a range of up to 42 days, how many of the chosen friends have no plan of their own that day. Only numbers are returned, never who is busy or with what. People who are not the caller's accepted friends count as free.",
        input: z.object({
          friendIds: z.array(z.uuid()).min(1).max(50),
          from: z.iso.date(),
          to: z.iso.date(),
        }),
        output: z.object({
          total: z.number().int(),
          days: z.array(z.object({ date: z.iso.date(), free: z.number().int() })),
        }),
        handler: async ({ input, supabase }) => {
          const friendIds = [...new Set(input.friendIds)];
          if (input.to < input.from) throw apiError(400, "The last day is before the first day");
          if ((Date.parse(input.to) - Date.parse(input.from)) / 86_400_000 >= MAX_DAYS)
            throw apiError(400, "A range can cover up to 42 days");
          // The database function checks each friendship itself and hands back days only.
          const { data, error } = await supabase.rpc("friend_busy_days", {
            _friend_ids: friendIds,
            _from: input.from,
            _to: input.to,
          });
          if (error) throw error;
          const busy = new Map<string, number>();
          for (const row of data ?? []) busy.set(row.day, (busy.get(row.day) ?? 0) + 1);
          const days: string[] = [];
          for (let day = input.from; day <= input.to && days.length < MAX_DAYS; ) {
            days.push(day);
            day = optionDays({ date: day, endDate: input.to })[1] ?? "9999-12-31";
          }
          return {
            total: friendIds.length,
            days: days.map((date) => ({ date, free: friendIds.length - (busy.get(date) ?? 0) })),
          };
        },
      }),
    ),
  },
});
