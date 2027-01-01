import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import {
  MAX_BLOCKS_PER_DAY,
  toUnavailable,
  UNAVAILABLE_COLUMNS,
  UnavailableBlock,
  UnavailableInput,
  unavailableProblem,
} from "@/lib/api-schemas/unavailable";

const MAX_DAYS = 100;
const DAY_MS = 86_400_000;

export const Route = createFileRoute("/api/public/unavailable")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listUnavailable",
        summary:
          "The time the caller marked as unavailable from `from` to `to`, with their private labels. A block without hours covers its whole day. Nobody else can read these.",
        input: z.object({ from: z.iso.date(), to: z.iso.date() }),
        output: z.object({ blocks: z.array(UnavailableBlock) }),
        handler: async ({ input, supabase, userId }) => {
          const span = (Date.parse(input.to) - Date.parse(input.from)) / DAY_MS;
          if (span < 0 || span > MAX_DAYS) throw apiError(400, "Choose a range of up to 100 days");
          const { data, error } = await supabase
            .from("unavailable_blocks")
            .select(UNAVAILABLE_COLUMNS)
            .eq("user_id", userId)
            .gte("day", input.from)
            .lte("day", input.to)
            .order("day")
            .order("start_time", { nullsFirst: true })
            .order("id");
          if (error) throw error;
          return { blocks: (data ?? []).map(toUnavailable) };
        },
      }),
      apiPost({
        name: "createUnavailable",
        summary:
          "Marks a day, or hours of it, as unavailable for the caller, with an optional private label. Friends then see the caller as busy for that time and nothing else.",
        input: UnavailableInput,
        output: UnavailableBlock,
        handler: async ({ input, supabase, userId }) => {
          const problem = unavailableProblem(input);
          if (problem) throw apiError(400, problem);
          const { count, error: countError } = await supabase
            .from("unavailable_blocks")
            .select("id", { count: "exact", head: true })
            .eq("user_id", userId)
            .eq("day", input.date);
          if (countError) throw countError;
          if ((count ?? 0) >= MAX_BLOCKS_PER_DAY) throw apiError(400, "This day already has many blocks");
          const { data, error } = await supabase
            .from("unavailable_blocks")
            .insert({
              user_id: userId,
              day: input.date,
              start_time: input.start ?? null,
              end_time: input.end ?? null,
              label: input.label ? input.label : null,
            })
            .select(UNAVAILABLE_COLUMNS)
            .single();
          if (error) throw error;
          return toUnavailable(data);
        },
      }),
    ),
  },
});
