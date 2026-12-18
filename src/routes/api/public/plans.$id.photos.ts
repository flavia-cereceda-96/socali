import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { decodeJpeg, loadPeople, unknownPerson } from "@/lib/api-people.server";
import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { Person } from "@/lib/api-schemas/person";

const Photo = z.object({ id: z.uuid(), url: z.string(), by: Person, isMine: z.boolean() });

export const Route = createFileRoute("/api/public/plans/$id/photos")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listPlanPhotos",
        summary: "The photos guests shared on a plan, newest first.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ photos: z.array(Photo) }),
        handler: async ({ input, supabase, userId }) => {
          const { data, error } = await supabase
            .from("event_photos")
            .select("id, user_id, storage_path, created_at")
            .eq("event_id", input.id)
            .order("created_at", { ascending: false })
            .order("id", { ascending: true })
            .limit(200);
          if (error) throw error;
          const people = await loadPeople(
            supabase,
            (data ?? []).map((p) => p.user_id),
          );
          return {
            photos: (data ?? []).map((p) => ({
              id: p.id,
              url: supabase.storage.from("event-photos").getPublicUrl(p.storage_path).data.publicUrl,
              by: people.get(p.user_id) ?? unknownPerson(p.user_id),
              isMine: p.user_id === userId,
            })),
          };
        },
      }),
      apiPost({
        name: "addPlanPhoto",
        summary: "Shares a JPEG, sent as base64, on a plan the caller is part of.",
        input: z.object({ id: z.uuid(), imageBase64: z.string().min(100).max(900_000) }),
        output: Photo,
        handler: async ({ input, supabase, userId }) => {
          const path = `${userId}/${input.id}/${crypto.randomUUID()}.jpg`;
          const { error: uploadError } = await supabase.storage
            .from("event-photos")
            .upload(path, decodeJpeg(input.imageBase64), { contentType: "image/jpeg" });
          if (uploadError) throw uploadError;
          const { data, error } = await supabase
            .from("event_photos")
            .insert({ event_id: input.id, user_id: userId, storage_path: path })
            .select("id")
            .single();
          if (error) {
            await supabase.storage.from("event-photos").remove([path]);
            throw error;
          }
          const people = await loadPeople(supabase, [userId]);
          return {
            id: data.id,
            url: supabase.storage.from("event-photos").getPublicUrl(path).data.publicUrl,
            by: people.get(userId) ?? unknownPerson(userId),
            isMine: true,
          };
        },
      }),
    ),
  },
});
