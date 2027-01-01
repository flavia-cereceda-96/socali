import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiHandlers, apiPost } from "@/lib/api-route";

const Clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const Kind = z.enum(["day", "time", "idea"]);
const DB_KIND = { day: "date", time: "time", idea: "what" } as const;

// The database's own refusals (voting closed, switch off, one each, limit reached, duplicate) are written to be
// shown to the person as they are.
const refused = (error: { code?: string; message?: string }) =>
  error.code === "P0001" ? apiError(409, error.message ?? "Not possible") : error;

export const Route = createFileRoute("/api/public/plans/$id/poll-options")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "addPollOption",
        summary:
          "Adds one option to a question of a plan's open poll: a day (or first and last day), a time, or an idea. Organisers can always add; friends only when the organiser allowed it, one per question.",
        input: z.object({
          id: z.uuid(),
          kind: Kind,
          date: z.iso.date().optional(),
          endDate: z.iso.date().optional(),
          time: Clock.optional(),
          endTime: Clock.optional(),
          title: z.string().trim().min(1).max(80).optional(),
        }),
        output: z.object({ optionId: z.uuid() }),
        handler: async ({ input, supabase }) => {
          if (input.kind === "day" && !input.date) throw apiError(400, "Choose a day");
          if (input.kind === "time" && !input.time) throw apiError(400, "Choose a start time");
          if (input.kind === "idea" && !input.title) throw apiError(400, "Type an idea");
          const { data, error } = await supabase.rpc("add_poll_option", {
            _event_id: input.id,
            _kind: DB_KIND[input.kind],
            ...(input.kind === "day" && input.date ? { _date: input.date } : {}),
            ...(input.kind === "day" && input.endDate ? { _end_date: input.endDate } : {}),
            ...(input.kind === "time" && input.time ? { _start_time: input.time } : {}),
            ...(input.kind === "time" && input.endTime ? { _end_time: input.endTime } : {}),
            ...(input.kind === "idea" && input.title ? { _title: input.title } : {}),
          });
          if (error) throw refused(error);
          if (!data) throw apiError(500, "Option not added");
          return { optionId: data };
        },
      }),
      apiDelete({
        name: "removePollOption",
        summary:
          "Takes an option out of a plan's open poll, with its votes. Organisers remove any option; the person who added one removes their own while voting is open.",
        input: z.object({ id: z.uuid(), kind: Kind, optionId: z.uuid() }),
        output: z.object({ optionId: z.uuid() }),
        handler: async ({ input, supabase }) => {
          // The option must belong to this plan, whatever id is sent.
          const table =
            input.kind === "day"
              ? supabase.from("event_date_options").select("id").eq("id", input.optionId).eq("event_id", input.id)
              : input.kind === "time"
                ? supabase.from("event_time_options").select("id").eq("id", input.optionId).eq("event_id", input.id)
                : supabase.from("event_what_options").select("id").eq("id", input.optionId).eq("event_id", input.id);
          const { data: found, error: findError } = await table.maybeSingle();
          if (findError) throw findError;
          if (!found) throw apiError(404, "Option not found");
          const { data, error } = await supabase.rpc("remove_poll_option", {
            _kind: DB_KIND[input.kind],
            _option_id: input.optionId,
          });
          if (error) throw refused(error);
          if (data !== true) throw apiError(404, "Option not found");
          return { optionId: input.optionId };
        },
      }),
    ),
  },
});
