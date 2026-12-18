import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { planHistory } from "@/lib/api-plans.server";
import { apiGet, apiHandlers } from "@/lib/api-route";
import { catchUps } from "@/lib/api-schemas/catch-up";
import { Person, toPerson, type PersonRow } from "@/lib/api-schemas/person";

const MAX_PEOPLE = 10;
// Only the most recent plans are searched; a friend not found in them counts as not seen in a while.
const RECENT_PAST = 500;
const COMING = 200;
const CHUNK = 100;
const PAGE = 1000;
const MAX_PAGES = 10;

export const Route = createFileRoute("/api/public/friends/catch-up")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listFriendsToCatchUp",
        summary:
          "Friends the caller has not been on a plan with for a while and has no coming plan with, longest gap first. `lastSeen` is the day of the last plan both went to, or null when there is none. `today` is the caller's local day.",
        input: z.object({ today: z.iso.date() }),
        output: z.object({
          people: z.array(z.object({ person: Person, lastSeen: z.iso.date().nullable() })),
        }),
        handler: async ({ input, supabase, userId }) => {
          // The friend list and the plan history do not depend on each other, so they are read side by side.
          const [{ data: rows, error }, history] = await Promise.all([
            supabase
              .from("friends")
              .select("id, user_id, friend_id")
              .eq("status", "accepted")
              .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
              .order("id", { ascending: true })
              .limit(PAGE),
            planHistory(supabase, userId, input.today),
          ]);
          if (error) throw error;
          const friendIds = [...new Set((rows ?? []).map((r) => (r.user_id === userId ? r.friend_id : r.user_id)))];
          if (friendIds.length === 0) return { people: [] };
          const friends = new Set(friendIds);

          const past = history.past.slice(0, RECENT_PAST);
          const coming = history.upcoming.slice(0, COMING);
          const pastDay = new Map(past.map((p) => [p.id, p.date ?? ""]));
          const comingIds = new Set(coming.map((p) => p.id));

          // `past` is most recent first, so the first day recorded for a friend is the last time they met.
          const lastSeen = new Map<string, string>();
          const planned = new Set<string>();
          for (const plan of past) {
            if (!friends.has(plan.created_by) || !plan.date) continue;
            if ((plan.creator_rsvp ?? "confirmed") === "confirmed" && !lastSeen.has(plan.created_by)) {
              lastSeen.set(plan.created_by, plan.date);
            }
          }
          for (const plan of coming) {
            if (friends.has(plan.created_by) && plan.creator_rsvp !== "declined") planned.add(plan.created_by);
          }

          const planIds = [...coming, ...past].map((p) => p.id);
          const chunks: string[][] = [];
          for (let start = 0; start < planIds.length; start += CHUNK) chunks.push(planIds.slice(start, start + CHUNK));
          // Each chunk of plans is read side by side; the pages inside one chunk still follow each other.
          const readChunk = async (chunk: string[]) => {
            const found: { event_id: string; user_id: string; status: string }[] = [];
            for (let page = 0; page < MAX_PAGES; page++) {
              const { data, error: partError } = await supabase
                .from("event_participants")
                .select("event_id, user_id, status")
                .in("event_id", chunk)
                .order("event_id", { ascending: true })
                .order("user_id", { ascending: true })
                .range(page * PAGE, page * PAGE + PAGE - 1);
              if (partError) throw partError;
              found.push(...(data ?? []));
              if ((data ?? []).length < PAGE) break;
            }
            return found;
          };
          for (const p of (await Promise.all(chunks.map(readChunk))).flat()) {
            if (!friends.has(p.user_id)) continue;
            if (comingIds.has(p.event_id)) {
              if (p.status !== "declined") planned.add(p.user_id);
            } else if (p.status === "confirmed") {
              const day = pastDay.get(p.event_id);
              const known = lastSeen.get(p.user_id);
              if (day && (!known || day > known)) lastSeen.set(p.user_id, day);
            }
          }

          const due = catchUps(friendIds, lastSeen, planned, input.today).slice(0, MAX_PEOPLE);
          if (due.length === 0) return { people: [] };
          const { data: profiles, error: profileError } = await supabase
            .from("profiles")
            .select("user_id, username, display_name, avatar_url")
            .in(
              "user_id",
              due.map((f) => f.userId),
            );
          if (profileError) throw profileError;
          const byId = new Map<string, PersonRow>((profiles ?? []).map((p) => [p.user_id, p]));
          return {
            people: due.flatMap((f) => {
              const row = byId.get(f.userId);
              return row ? [{ person: toPerson(row), lastSeen: f.lastSeen }] : [];
            }),
          };
        },
      }),
    ),
  },
});
