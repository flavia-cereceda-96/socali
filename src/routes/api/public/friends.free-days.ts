import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import {
  DateChoice,
  MAX_DATE_OPTIONS,
  dateChoiceProblem,
  freeCount,
} from "@/lib/api-schemas/poll";

export const Route = createFileRoute("/api/public/friends/free-days")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "countFreeFriends",
        summary:
          "For each date option, how many of the chosen friends have no plan of their own on any day it covers. Only numbers are returned, never who is busy or with what. People who are not the caller's accepted friends count as free.",
        input: z.object({
          friendIds: z.array(z.uuid()).min(1).max(50),
          options: z.array(DateChoice).min(1).max(MAX_DATE_OPTIONS),
        }),
        output: z.object({
          total: z.number().int(),
          options: z.array(
            z.object({
              date: z.iso.date(),
              endDate: z.iso.date().nullable(),
              free: z.number().int(),
            }),
          ),
        }),
        handler: async ({ input, supabase }) => {
          const friendIds = [...new Set(input.friendIds)];
          for (const option of input.options) {
            const problem = dateChoiceProblem(option);
            if (problem) throw apiError(400, problem);
          }
          // One read per option: the database function checks each friendship itself and hands back days only.
          const reads = await Promise.all(
            input.options.map((option) =>
              supabase.rpc("friend_busy_days", {
                _friend_ids: friendIds,
                _from: option.date,
                _to:
                  option.endDate && option.endDate > option.date
                    ? option.endDate
                    : option.date,
              }),
            ),
          );
          return {
            total: friendIds.length,
            options: input.options.map((option, i) => {
              const read = reads[i];
              if (!read || read.error)
                throw read?.error ?? apiError(500, "Availability not read");
              const busy = new Map<string, Set<string>>();
              for (const row of read.data ?? []) {
                const days = busy.get(row.user_id) ?? new Set<string>();
                days.add(row.day);
                busy.set(row.user_id, days);
              }
              return {
                date: option.date,
                endDate:
                  option.endDate && option.endDate > option.date
                    ? option.endDate
                    : null,
                free: freeCount(option, friendIds, busy),
              };
            }),
          };
        },
      }),
    ),
  },
});
