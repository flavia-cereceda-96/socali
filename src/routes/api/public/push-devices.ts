import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiHandlers, apiPost } from "@/lib/api-route";

// What the phone's system hands the app: Apple's hex device token on iPhone, a Firebase token on Android.
const Token = z.string().trim().min(20).max(4096);

export const Route = createFileRoute("/api/public/push-devices")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "registerPushDevice",
        summary: "Lets this phone receive the caller's notifications. Answers false while they have push turned off.",
        input: z.object({ token: Token, platform: z.enum(["ios", "android"]) }),
        output: z.object({ registered: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          const { data: profile, error } = await supabase
            .from("profiles")
            .select("push_notifications")
            .eq("user_id", userId)
            .maybeSingle();
          if (error) throw error;
          if (profile?.push_notifications !== true) return { registered: false };
          // A phone belongs to whoever is signed in on it now: the row may still name the previous account, which
          // the caller's own access cannot rewrite.
          const { createAdminClient } = await import("@/lib/server-supabase");
          const admin = createAdminClient();
          if (!admin) throw apiError(503, "Notifications are unavailable right now");
          const token = input.platform === "ios" ? input.token.toLowerCase() : input.token;
          const { error: saveError } = await admin
            .from("user_push_tokens")
            .upsert(
              { user_id: userId, token, platform: input.platform, updated_at: new Date().toISOString() },
              { onConflict: "token" },
            );
          if (saveError) throw saveError;
          return { registered: true };
        },
      }),
      apiDelete({
        name: "removePushDevice",
        summary: "Stops this phone receiving the caller's notifications, as on sign-out.",
        input: z.object({ token: Token }),
        output: z.object({ removed: z.literal(true) }),
        handler: async ({ input, supabase, userId }) => {
          const { error } = await supabase
            .from("user_push_tokens")
            .delete()
            .eq("user_id", userId)
            .in("token", [input.token, input.token.toLowerCase()]);
          if (error) throw error;
          return { removed: true as const };
        },
      }),
    ),
  },
});
