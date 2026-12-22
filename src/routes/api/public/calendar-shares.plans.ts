import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { SharedPlan } from "@/lib/api-schemas/calendar-share";

const MAX_FRIENDS = 5;
const MAX_DAYS = 100;
const DAY_MS = 86_400_000;
const hhmm = (value: string | null) => (value ? value.slice(0, 5) : null);

export const Route = createFileRoute("/api/public/calendar-shares/plans")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listSharedCalendarPlans",
        summary:
          "The plans, from `from` to `to`, of each chosen friend who shares calendars with the caller: what and when, for plans they made or said yes to. A friend who does not share calendars comes back with no plans.",
        input: z.object({
          friendIds: z.array(z.uuid()).min(1).max(MAX_FRIENDS),
          from: z.iso.date(),
          to: z.iso.date(),
        }),
        output: z.object({ friends: z.array(z.object({ userId: z.uuid(), plans: z.array(SharedPlan) })) }),
        handler: async ({ input, supabase }) => {
          const span = (Date.parse(input.to) - Date.parse(input.from)) / DAY_MS;
          if (span < 0 || span > MAX_DAYS) throw apiError(400, "Choose a range of up to 100 days");
          const friendIds = [...new Set(input.friendIds)];
          // The database function checks the friendship and the accepted share itself, so nothing else can leak.
          const reads = await Promise.all(
            friendIds.map((id) =>
              supabase.rpc("shared_calendar_plans", { _friend_id: id, _from: input.from, _to: input.to }),
            ),
          );
          return {
            friends: friendIds.map((userId, place) => {
              const read = reads[place];
              if (!read || read.error) throw read?.error ?? apiError(500, "Plans could not be read");
              return {
                userId,
                plans: (read.data ?? []).map((row) => ({
                  title: row.title,
                  emoji: row.emoji,
                  date: row.first_day,
                  endDate: row.last_day > row.first_day ? row.last_day : null,
                  time: hhmm(row.start_time),
                  endTime: hhmm(row.end_time),
                })),
              };
            }),
          };
        },
      }),
    ),
  },
});
