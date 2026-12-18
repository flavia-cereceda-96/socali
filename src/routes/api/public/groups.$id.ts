import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { loadPeople } from "@/lib/api-people.server";
import { apiDelete, apiError, apiGet, apiHandlers, apiPatch } from "@/lib/api-route";
import { Group, toGroup } from "@/lib/api-schemas/group";
import { Person } from "@/lib/api-schemas/person";

export const Route = createFileRoute("/api/public/groups/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getGroup",
        summary: "One group with its members and the people still invited.",
        input: z.object({ id: z.uuid() }),
        output: z.object({
          group: Group,
          members: z.array(z.object({ person: Person, isAdmin: z.boolean(), isCreator: z.boolean() })),
          invited: z.array(Person),
          // What the caller is to this group.
          isCreator: z.boolean(),
          isAdmin: z.boolean(),
          isInvited: z.boolean(),
        }),
        handler: async ({ input, supabase, userId }) => {
          const [{ data: group, error }, { data: rows, error: memberError }] = await Promise.all([
            supabase
              .from("groups")
              .select("id, name, emoji, description, avatar_url, created_by")
              .eq("id", input.id)
              .maybeSingle(),
            supabase.from("group_members").select("user_id, membership_status, role").eq("group_id", input.id),
          ]);
          if (error) throw error;
          if (!group) throw apiError(404, "Group not found");
          if (memberError) throw memberError;
          const people = await loadPeople(
            supabase,
            (rows ?? []).map((m) => m.user_id),
          );
          const accepted = (rows ?? []).filter((m) => m.membership_status === "accepted");
          const members = accepted
            .flatMap((m) => {
              const person = people.get(m.user_id);
              return person
                ? [{ person, isAdmin: m.role === "admin" || m.user_id === group.created_by, isCreator: m.user_id === group.created_by }]
                : [];
            })
            .sort((a, b) => Number(b.isCreator) - Number(a.isCreator) || a.person.name.localeCompare(b.person.name));
          const invited = (rows ?? [])
            .filter((m) => m.membership_status === "pending")
            .flatMap((m) => {
              const person = people.get(m.user_id);
              return person ? [person] : [];
            });
          const mine = (rows ?? []).find((m) => m.user_id === userId);
          const isCreator = group.created_by === userId;
          return {
            group: toGroup(group, accepted.length),
            members,
            invited,
            isCreator,
            isAdmin: isCreator || (mine?.membership_status === "accepted" && mine.role === "admin"),
            isInvited: mine?.membership_status === "pending",
          };
        },
      }),
      apiPatch({
        name: "updateGroup",
        summary: "Renames a group or changes its description.",
        input: z.object({
          id: z.uuid(),
          name: z.string().trim().min(1).max(60).optional(),
          description: z.string().trim().max(300).nullable().optional(),
        }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase }) => {
          const changes = {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.description !== undefined ? { description: input.description || null } : {}),
          };
          if (Object.keys(changes).length === 0) return { id: input.id };
          const { data, error } = await supabase.from("groups").update(changes).eq("id", input.id).select("id");
          if (error) throw error;
          if (!data || data.length === 0) throw apiError(403, "Only the group's admins can change it");
          return { id: input.id };
        },
      }),
      apiDelete({
        name: "deleteGroup",
        summary: "Deletes a group the caller created, for all its members.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          const { data, error } = await supabase
            .from("groups")
            .delete()
            .eq("id", input.id)
            .eq("created_by", userId)
            .select("id");
          if (error) throw error;
          if (!data || data.length === 0) throw apiError(403, "Only the group's creator can delete it");
          return { id: input.id };
        },
      }),
    ),
  },
});
