import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { BusyHours, toBusyHours } from "@/lib/api-schemas/unavailable";

const MAX_FRIENDS = 5;
const MAX_DAYS = 100;
const DAY_MS = 86_400_000;

export const Route = createFileRoute("/api/public/friends/busy-hours")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listFriendBusyHours",
        summary:
          "When each chosen friend is busy from `from` to `to`: the hours of plans they made or said yes to and of time they marked unavailable. A block without hours covers its whole day. Only the day and hours are returned, never what it is. People who are not the caller's accepted friends come back with nothing.",
        input: z.object({
          friendIds: z.array(z.uuid()).min(1).max(MAX_FRIENDS),
          from: z.iso.date(),
          to: z.iso.date(),
        }),
        output: z.object({
          friends: z.array(z.object({ userId: z.uuid(), busy: z.array(BusyHours) })),
        }),
        handler: async ({ input, supabase }) => {
          const span = (Date.parse(input.to) - Date.parse(input.from)) / DAY_MS;
          if (span < 0 || span > MAX_DAYS) throw apiError(400, "Choose a range of up to 100 days");
          const friendIds = [...new Set(input.friendIds)];
          // The database function checks the friendship itself and hands back hours only, so no detail can leak.
          const { data, error } = await supabase.rpc("friend_busy_hours", {
            _friend_ids: friendIds,
            _from: input.from,
            _to: input.to,
          });
          if (error) throw error;
          const busy = new Map<string, z.input<typeof BusyHours>[]>(friendIds.map((id) => [id, []]));
          for (const row of data ?? []) busy.get(row.user_id)?.push(toBusyHours(row));
          return { friends: friendIds.map((userId) => ({ userId, busy: busy.get(userId) ?? [] })) };
        },
      }),
    ),
  },
});
