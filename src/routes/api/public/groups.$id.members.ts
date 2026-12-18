import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { friendIdsOf } from "@/lib/api-people.server";
import { apiError, apiDelete, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/groups/$id/members")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "inviteToGroup",
        summary: "Invites more of the caller's friends to a group they administer.",
        input: z.object({ id: z.uuid(), userIds: z.array(z.uuid()).min(1).max(50) }),
        output: z.object({ invited: z.number().int() }),
        handler: async ({ input, supabase, userId }) => {
          const friends = await friendIdsOf(supabase, userId);
          const { data: existing, error: existingError } = await supabase
            .from("group_members")
            .select("user_id")
            .eq("group_id", input.id);
          if (existingError) throw existingError;
          const already = new Set((existing ?? []).map((m) => m.user_id));
          const invitees = [...new Set(input.userIds)].filter((id) => friends.has(id) && !already.has(id));
          if (invitees.length === 0) return { invited: 0 };
          const { error } = await supabase
            .from("group_members")
            .insert(invitees.map((id) => ({ group_id: input.id, user_id: id, membership_status: "pending" })));
          if (error) throw error;
          const { error: feedError } = await supabase.from("activity_feed").insert(
            invitees.map((id) => ({
              user_id: id,
              type: "group_invite",
              source_user_id: userId,
              group_id: input.id,
              is_read: false,
            })),
          );
          if (feedError) console.error("inviteToGroup: invitations not announced", feedError.message);
          return { invited: invitees.length };
        },
      }),
      apiDelete({
        name: "removeFromGroup",
        summary: "Removes a member from a group; with the caller's own id, leaves the group.",
        input: z.object({ id: z.uuid(), userId: z.uuid() }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase }) => {
          // Row-level security allows this for the member themselves and the group's admins.
          const { data, error } = await supabase
            .from("group_members")
            .delete()
            .eq("group_id", input.id)
            .eq("user_id", input.userId)
            .select("id");
          if (error) throw error;
          if (!data || data.length === 0) throw apiError(404, "Member not found");
          return { id: input.id };
        },
      }),
    ),
  },
});
