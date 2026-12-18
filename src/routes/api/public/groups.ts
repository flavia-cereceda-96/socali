import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { friendIdsOf } from "@/lib/api-people.server";
import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { Group, toGroup } from "@/lib/api-schemas/group";

export const Route = createFileRoute("/api/public/groups")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listGroups",
        summary: "The groups the caller belongs to and the group invitations waiting for their answer.",
        output: z.object({ groups: z.array(Group), invitations: z.array(Group) }),
        handler: async ({ supabase, userId }) => {
          const { data: memberships, error } = await supabase
            .from("group_members")
            .select("group_id, membership_status")
            .eq("user_id", userId);
          if (error) throw error;
          const ids = (memberships ?? []).map((m) => m.group_id);
          if (ids.length === 0) return { groups: [], invitations: [] };
          const { data: rows, error: groupError } = await supabase
            .from("groups")
            .select("id, name, emoji, description, avatar_url, created_at")
            .in("id", ids)
            .order("created_at", { ascending: false })
            .order("id", { ascending: true });
          if (groupError) throw groupError;
          const { data: members, error: memberError } = await supabase
            .from("group_members")
            .select("group_id")
            .in("group_id", ids)
            .eq("membership_status", "accepted");
          if (memberError) throw memberError;
          const counts = new Map<string, number>();
          for (const m of members ?? []) counts.set(m.group_id, (counts.get(m.group_id) ?? 0) + 1);
          const pending = new Set(
            (memberships ?? []).filter((m) => m.membership_status === "pending").map((m) => m.group_id),
          );
          const accepted = new Set(
            (memberships ?? []).filter((m) => m.membership_status === "accepted").map((m) => m.group_id),
          );
          const all = (rows ?? []).map((g) => toGroup(g, counts.get(g.id) ?? 0));
          return {
            groups: all.filter((g) => accepted.has(g.id)),
            invitations: all.filter((g) => pending.has(g.id)),
          };
        },
      }),
      apiPost({
        name: "createGroup",
        summary: "Creates a group and invites the chosen friends to it.",
        input: z.object({
          name: z.string().trim().min(1).max(60),
          emoji: z.string().trim().min(1).max(16).optional(),
          memberIds: z.array(z.uuid()).min(1).max(50),
        }),
        output: Group,
        handler: async ({ input, supabase, userId }) => {
          const friends = await friendIdsOf(supabase, userId);
          const invitees = [...new Set(input.memberIds)].filter((id) => friends.has(id));
          const { data: group, error } = await supabase
            .from("groups")
            .insert({ name: input.name, created_by: userId, ...(input.emoji ? { emoji: input.emoji } : {}) })
            .select("id, name, emoji, description, avatar_url")
            .single();
          if (error) throw error;
          // The group's creator joins automatically; everyone else gets an invitation to answer.
          if (invitees.length > 0) {
            const { error: memberError } = await supabase
              .from("group_members")
              .insert(invitees.map((id) => ({ group_id: group.id, user_id: id, membership_status: "pending" })));
            if (memberError) throw memberError;
            const { error: feedError } = await supabase.from("activity_feed").insert(
              invitees.map((id) => ({
                user_id: id,
                type: "group_invite",
                source_user_id: userId,
                group_id: group.id,
                is_read: false,
              })),
            );
            if (feedError) console.error("createGroup: invitations not announced", feedError.message);
          }
          return toGroup(group, 1);
        },
      }),
    ),
  },
});
