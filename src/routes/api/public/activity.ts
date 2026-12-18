import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { loadPeople } from "@/lib/api-people.server";
import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { Person } from "@/lib/api-schemas/person";

export const Route = createFileRoute("/api/public/activity")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listActivity",
        summary: "The caller's latest notifications, newest first.",
        output: z.object({
          items: z.array(
            z.object({
              id: z.uuid(),
              // What happened, such as "invitation", "comment", "mention", "rsvp_accepted" or "group_invite".
              // New kinds appear over time, so the phone shows a general line for one it does not know.
              type: z.string(),
              isRead: z.boolean(),
              createdAt: z.iso.datetime({ offset: true }),
              actor: Person.nullable(),
              planId: z.uuid().nullable(),
              planTitle: z.string().nullable(),
              groupId: z.uuid().nullable(),
              groupName: z.string().nullable(),
              commentText: z.string().nullable(),
            }),
          ),
        }),
        handler: async ({ supabase, userId }) => {
          const { data: items, error } = await supabase
            .from("activity_feed")
            .select("id, type, is_read, created_at, source_user_id, event_id, group_id, comment_id")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .order("id", { ascending: true })
            .limit(50);
          if (error) throw error;
          const rows = items ?? [];
          const ids = (pick: (row: (typeof rows)[number]) => string | null) => [
            ...new Set(rows.flatMap((r) => (pick(r) ? [pick(r) as string] : []))),
          ];
          const people = await loadPeople(
            supabase,
            ids((r) => r.source_user_id),
          );
          const eventIds = ids((r) => r.event_id);
          const groupIds = ids((r) => r.group_id);
          const commentIds = ids((r) => r.comment_id);
          const [events, groups, comments] = await Promise.all([
            eventIds.length ? supabase.from("events").select("id, title").in("id", eventIds) : { data: [], error: null },
            groupIds.length ? supabase.from("groups").select("id, name").in("id", groupIds) : { data: [], error: null },
            commentIds.length
              ? supabase.from("event_comments").select("id, content").in("id", commentIds)
              : { data: [], error: null },
          ]);
          if (events.error) throw events.error;
          if (groups.error) throw groups.error;
          if (comments.error) throw comments.error;
          const titles = new Map((events.data ?? []).map((e) => [e.id, e.title]));
          const names = new Map((groups.data ?? []).map((g) => [g.id, g.name]));
          const texts = new Map((comments.data ?? []).map((c) => [c.id, c.content]));
          return {
            items: rows.map((r) => ({
              id: r.id,
              type: r.type,
              isRead: r.is_read,
              createdAt: new Date(r.created_at).toISOString(),
              actor: (r.source_user_id && people.get(r.source_user_id)) || null,
              planId: r.event_id && titles.has(r.event_id) ? r.event_id : null,
              planTitle: (r.event_id && titles.get(r.event_id)) || null,
              groupId: r.group_id && names.has(r.group_id) ? r.group_id : null,
              groupName: (r.group_id && names.get(r.group_id)) || null,
              commentText: (r.comment_id && texts.get(r.comment_id)) || null,
            })),
          };
        },
      }),
      apiPost({
        name: "markActivityRead",
        summary: "Marks the caller's notifications as read; group invitations stay unread until answered.",
        output: z.object({ ok: z.literal(true) }),
        handler: async ({ supabase, userId }) => {
          const { error } = await supabase
            .from("activity_feed")
            .update({ is_read: true })
            .eq("user_id", userId)
            .eq("is_read", false)
            .neq("type", "group_invite");
          if (error) throw error;
          return { ok: true as const };
        },
      }),
    ),
  },
});
