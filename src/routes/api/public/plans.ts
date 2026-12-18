import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { toPerson, type PersonRow } from "@/lib/api-schemas/person";
import { EVENT_COLUMNS, Plan, toPlan, type EventRow } from "@/lib/api-schemas/plan";

const MAX_PLANS = 100;

export const Route = createFileRoute("/api/public/plans")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listPlans",
        summary: "Plans the caller made or is invited to, soonest first; declined invitations are left out.",
        input: z.object({ from: z.iso.date().optional(), to: z.iso.date().optional() }),
        output: z.object({ plans: z.array(Plan) }),
        handler: async ({ input, supabase, userId }) => {
          // Row-level security already limits events to the caller's own and invited ones.
          let query = supabase.from("events").select(EVENT_COLUMNS);
          if (input.to) {
            query = query.lte("date", input.to);
            if (input.from) query = query.or(`date.gte.${input.from},end_date.gte.${input.from}`);
          } else if (input.from) {
            query = query.or(`date.gte.${input.from},end_date.gte.${input.from},date.is.null`);
          }
          const { data: events, error } = await query
            .order("date", { ascending: true, nullsFirst: false })
            .order("id", { ascending: true })
            .limit(MAX_PLANS);
          if (error) throw error;
          const rows = (events ?? []) as EventRow[];
          if (rows.length === 0) return { plans: [] };

          const { data: participants, error: partError } = await supabase
            .from("event_participants")
            .select("event_id, user_id, status")
            .in(
              "event_id",
              rows.map((e) => e.id),
            );
          if (partError) throw partError;

          const personIds = new Set<string>();
          for (const e of rows) if (e.creator_rsvp === "confirmed") personIds.add(e.created_by);
          for (const p of participants ?? []) if (p.status === "confirmed") personIds.add(p.user_id);
          const people = new Map<string, PersonRow>();
          if (personIds.size > 0) {
            const { data: profiles, error: profileError } = await supabase
              .from("profiles")
              .select("user_id, username, display_name, avatar_url")
              .in("user_id", [...personIds]);
            if (profileError) throw profileError;
            for (const p of profiles ?? []) people.set(p.user_id, p);
          }

          const plans = rows.flatMap((e) => {
            const mine = (participants ?? []).filter((p) => p.event_id === e.id);
            const myStatus = mine.find((p) => p.user_id === userId)?.status;
            // A declined invitation stays out of the caller's lists.
            if (e.created_by !== userId && myStatus === "declined") return [];
            const goingIds = [
              ...(e.creator_rsvp === "confirmed" ? [e.created_by] : []),
              ...mine.filter((p) => p.status === "confirmed").map((p) => p.user_id),
            ];
            const going = [...new Set(goingIds)].flatMap((id) => {
              const person = people.get(id);
              return person ? [toPerson(person)] : [];
            });
            return [toPlan(e, userId, myStatus, going)];
          });
          return { plans };
        },
      }),
      apiPost({
        name: "createPlan",
        summary: "Creates a plan on a set day and invites the chosen friends.",
        input: z.object({
          title: z.string().trim().min(1).max(120),
          emoji: z.string().trim().min(1).max(16).optional(),
          date: z.iso.date(),
          time: z
            .string()
            .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
            .optional(),
          location: z.string().trim().max(200).optional(),
          inviteUserIds: z.array(z.uuid()).max(50).optional(),
        }),
        output: Plan,
        handler: async ({ input, supabase, userId }) => {
          // Only accepted friends can be invited, whatever the phone sends.
          const wanted = [...new Set(input.inviteUserIds ?? [])].filter((id) => id !== userId);
          let invitees: string[] = [];
          if (wanted.length > 0) {
            const { data: friendRows, error: friendError } = await supabase
              .from("friends")
              .select("user_id, friend_id")
              .eq("status", "accepted")
              .or(`user_id.eq.${userId},friend_id.eq.${userId}`);
            if (friendError) throw friendError;
            const friendIds = new Set((friendRows ?? []).map((f) => (f.user_id === userId ? f.friend_id : f.user_id)));
            invitees = wanted.filter((id) => friendIds.has(id));
          }

          const { data: event, error } = await supabase
            .from("events")
            .insert({
              title: input.title,
              ...(input.emoji ? { emoji: input.emoji } : {}),
              date: input.date,
              time: input.time ?? null,
              location: input.location || null,
              date_confirmed: true,
              created_by: userId,
            })
            .select(EVENT_COLUMNS)
            .single();
          if (error) throw error;
          const row = event as EventRow;

          if (invitees.length > 0) {
            const { error: inviteError } = await supabase
              .from("event_participants")
              .insert(invitees.map((id) => ({ event_id: row.id, user_id: id, status: "pending", role: "attendee" })));
            if (inviteError) throw inviteError;
            // The invitation in each friend's activity, which also drives their notifications.
            const { error: feedError } = await supabase
              .from("activity_feed")
              .insert(
                invitees.map((id) => ({ user_id: id, type: "invitation", event_id: row.id, source_user_id: userId })),
              );
            if (feedError) console.error("createPlan: invitations not announced", feedError.message);
          }

          const { data: me } = await supabase
            .from("profiles")
            .select("user_id, username, display_name, avatar_url")
            .eq("user_id", userId)
            .maybeSingle();
          return toPlan(row, userId, undefined, me && row.creator_rsvp === "confirmed" ? [toPerson(me)] : []);
        },
      }),
    ),
  },
});
