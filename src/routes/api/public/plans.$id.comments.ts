import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { loadPeople, unknownPerson } from "@/lib/api-people.server";
import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { Person } from "@/lib/api-schemas/person";

const Comment = z.object({
  id: z.uuid(),
  author: Person,
  text: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
  isMine: z.boolean(),
});

export const Route = createFileRoute("/api/public/plans/$id/comments")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listPlanComments",
        summary: "The comments on a plan, oldest first.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ comments: z.array(Comment) }),
        handler: async ({ input, supabase, userId }) => {
          const { data, error } = await supabase
            .from("event_comments")
            .select("id, user_id, content, created_at")
            .eq("event_id", input.id)
            .order("created_at", { ascending: true })
            .order("id", { ascending: true })
            .limit(200);
          if (error) throw error;
          const people = await loadPeople(
            supabase,
            (data ?? []).map((c) => c.user_id),
          );
          return {
            comments: (data ?? []).map((c) => ({
              id: c.id,
              author: people.get(c.user_id) ?? unknownPerson(c.user_id),
              text: c.content,
              createdAt: new Date(c.created_at).toISOString(),
              isMine: c.user_id === userId,
            })),
          };
        },
      }),
      apiPost({
        name: "addPlanComment",
        summary: "Adds a comment to a plan and tells the other guests.",
        input: z.object({ id: z.uuid(), text: z.string().trim().min(1).max(1000) }),
        output: Comment,
        handler: async ({ input, supabase, userId }) => {
          const { data: comment, error } = await supabase
            .from("event_comments")
            .insert({ event_id: input.id, user_id: userId, content: input.text })
            .select("id, content, created_at")
            .single();
          if (error) throw error;

          // Everyone else on the plan hears about it; an @username gets its own mention as well.
          const [{ data: participants }, { data: event }] = await Promise.all([
            supabase.from("event_participants").select("user_id").eq("event_id", input.id),
            supabase.from("events").select("created_by").eq("id", input.id).maybeSingle(),
          ]);
          const others = new Set([...(participants ?? []).map((p) => p.user_id), ...(event ? [event.created_by] : [])]);
          others.delete(userId);
          if (others.size > 0) {
            const { error: feedError } = await supabase.from("activity_feed").insert(
              [...others].map((id) => ({
                user_id: id,
                type: "comment",
                event_id: input.id,
                source_user_id: userId,
                comment_id: comment.id,
              })),
            );
            if (feedError) console.error("addPlanComment: comment not announced", feedError.message);
          }
          const mentions = [...input.text.matchAll(/@([\w-]+)/g)].flatMap((m) => (m[1] ? [m[1].toLowerCase()] : []));
          if (mentions.length > 0) {
            const { data: mentioned } = await supabase.from("profiles").select("user_id").in("username", mentions);
            const rows = (mentioned ?? [])
              .filter((p) => p.user_id !== userId)
              .map((p) => ({
                user_id: p.user_id,
                type: "mention",
                event_id: input.id,
                source_user_id: userId,
                comment_id: comment.id,
              }));
            if (rows.length > 0) {
              const { error: mentionError } = await supabase.from("activity_feed").insert(rows);
              if (mentionError) console.error("addPlanComment: mention not announced", mentionError.message);
            }
          }

          const people = await loadPeople(supabase, [userId]);
          return {
            id: comment.id,
            author: people.get(userId) ?? unknownPerson(userId),
            text: comment.content,
            createdAt: new Date(comment.created_at).toISOString(),
            isMine: true,
          };
        },
      }),
    ),
  },
});
