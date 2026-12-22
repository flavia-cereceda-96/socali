import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { loadPeople } from "@/lib/api-people.server";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { CalendarShareState, calendarShareState } from "@/lib/api-schemas/calendar-share";
import { Person } from "@/lib/api-schemas/person";

const pair = (a: string, b: string) =>
  `and(requester_id.eq.${a},recipient_id.eq.${b}),and(requester_id.eq.${b},recipient_id.eq.${a})`;

export const Route = createFileRoute("/api/public/calendar-shares")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listCalendarShares",
        summary: "The friends the caller shares calendars with, and the requests still waiting either way.",
        output: z.object({ shares: z.array(z.object({ person: Person, state: CalendarShareState })) }),
        handler: async ({ supabase, userId }) => {
          // Row-level security returns only the caller's own shares.
          const { data, error } = await supabase
            .from("calendar_shares")
            .select("requester_id, recipient_id, status, created_at, id")
            .order("created_at", { ascending: false })
            .order("id", { ascending: true })
            .limit(200);
          if (error) throw error;
          const rows = data ?? [];
          const other = (row: (typeof rows)[number]) => (row.requester_id === userId ? row.recipient_id : row.requester_id);
          const people = await loadPeople(supabase, rows.map(other));
          return {
            shares: rows.flatMap((row) => {
              const person = people.get(other(row));
              return person ? [{ person, state: calendarShareState(row, userId) }] : [];
            }),
          };
        },
      }),
      apiPost({
        name: "requestCalendarShare",
        summary:
          "Asks a friend to share calendars, so both see each other's plans by name. When that friend already asked the caller, this accepts their request.",
        input: z.object({ userId: z.uuid() }),
        output: z.object({ state: CalendarShareState }),
        handler: async ({ input, supabase, userId }) => {
          if (input.userId === userId) throw apiError(400, "That's your own calendar");
          const { data: existing, error: findError } = await supabase
            .from("calendar_shares")
            .select("id, requester_id, recipient_id, status")
            .or(pair(userId, input.userId))
            .maybeSingle();
          if (findError) throw findError;
          if (existing && calendarShareState(existing, userId) !== "incoming") {
            return { state: calendarShareState(existing, userId) };
          }
          if (existing) {
            const { error } = await supabase.from("calendar_shares").update({ status: "accepted" }).eq("id", existing.id);
            if (error) throw error;
            return { state: "sharing" as const };
          }
          // Row-level security lets only friends ask each other; the database tells the friend.
          const { error } = await supabase
            .from("calendar_shares")
            .insert({ requester_id: userId, recipient_id: input.userId, status: "pending" });
          if (error) {
            if (error.code === "42501") throw apiError(403, "Only friends can share calendars");
            throw error;
          }
          return { state: "requested" as const };
        },
      }),
    ),
  },
});
