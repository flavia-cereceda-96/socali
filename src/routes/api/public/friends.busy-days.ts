import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";

const MAX_FRIENDS = 5;
const MAX_DAYS = 100;
const DAY_MS = 86_400_000;

export const Route = createFileRoute("/api/public/friends/busy-days")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listFriendBusyDays",
        summary:
          "The days, from `from` to `to`, on which each chosen friend already has a plan they made or said yes to. Only the days are returned, never anything about the plans. People who are not the caller's accepted friends come back with no days.",
        input: z.object({
          friendIds: z.array(z.uuid()).min(1).max(MAX_FRIENDS),
          from: z.iso.date(),
          to: z.iso.date(),
        }),
        output: z.object({
          friends: z.array(z.object({ userId: z.uuid(), days: z.array(z.iso.date()) })),
        }),
        handler: async ({ input, supabase }) => {
          const span = (Date.parse(input.to) - Date.parse(input.from)) / DAY_MS;
          if (span < 0 || span > MAX_DAYS) throw apiError(400, "Choose a range of up to 100 days");
          const friendIds = [...new Set(input.friendIds)];
          // The database function checks the friendship itself and hands back days only, so no plan detail can leak.
          const { data, error } = await supabase.rpc("friend_busy_days", {
            _friend_ids: friendIds,
            _from: input.from,
            _to: input.to,
          });
          if (error) throw error;
          const days = new Map<string, string[]>(friendIds.map((id) => [id, []]));
          for (const row of data ?? []) days.get(row.user_id)?.push(row.day);
          return { friends: friendIds.map((userId) => ({ userId, days: days.get(userId) ?? [] })) };
        },
      }),
    ),
  },
});
