import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { buildPlans } from "@/lib/api-plans.server";
import { LinkLabel, LinkUrl } from "@/lib/api-schemas/link";
import { toPerson } from "@/lib/api-schemas/person";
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
          return { plans: await buildPlans(supabase, userId, (events ?? []) as EventRow[]) };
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
          // The last day of a plan that runs over several days; left out for a plan on one day.
          endDate: z.iso.date().optional(),
          // A page for the plan, such as where to buy tickets, and the words shown for it.
          linkUrl: LinkUrl.optional(),
          linkLabel: LinkLabel.optional(),
          // Where the place is on the map, when it was picked from the place search.
          latitude: z.number().min(-90).max(90).optional(),
          longitude: z.number().min(-180).max(180).optional(),
          inviteUserIds: z.array(z.uuid()).max(50).optional(),
        }),
        // planNumber counts the caller's own plans, this one included; invitedCount is how many people were invited.
        output: Plan.extend({ planNumber: z.number().int(), invitedCount: z.number().int() }),
        handler: async ({ input, supabase, userId }) => {
          if (input.endDate && input.endDate < input.date) throw apiError(400, "The last day is before the first day");
          const located = input.location && input.latitude !== undefined && input.longitude !== undefined;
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
              end_date: input.endDate && input.endDate > input.date ? input.endDate : null,
              link_url: input.linkUrl ?? null,
              link_label: input.linkUrl ? input.linkLabel || null : null,
              latitude: located ? (input.latitude ?? null) : null,
              longitude: located ? (input.longitude ?? null) : null,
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
          const { count, error: countError } = await supabase
            .from("events")
            .select("id", { count: "exact", head: true })
            .eq("created_by", userId);
          if (countError) console.error("createPlan: plans not counted", countError.message);
          return {
            ...toPlan(row, userId, undefined, me && row.creator_rsvp === "confirmed" ? [toPerson(me)] : []),
            planNumber: Math.max(count ?? 1, 1),
            invitedCount: invitees.length,
          };
        },
      }),
    ),
  },
});
