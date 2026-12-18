import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { decodeJpeg } from "@/lib/api-people.server";
import { apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/me/avatar")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setMyAvatar",
        summary: "Replaces the caller's profile photo with a JPEG sent as base64.",
        input: z.object({ imageBase64: z.string().min(100).max(900_000) }),
        output: z.object({ avatarUrl: z.string() }),
        handler: async ({ input, supabase, userId }) => {
          const path = `${userId}/avatar.jpg`;
          const { error: uploadError } = await supabase.storage
            .from("avatars")
            .upload(path, decodeJpeg(input.imageBase64), { upsert: true, contentType: "image/jpeg" });
          if (uploadError) throw uploadError;
          // The time stamp makes every screen fetch the new photo instead of a cached one.
          const avatarUrl = `${supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl}?t=${Date.now()}`;
          const { error } = await supabase.from("profiles").update({ avatar_url: avatarUrl }).eq("user_id", userId);
          if (error) throw error;
          return { avatarUrl };
        },
      }),
    ),
  },
});
