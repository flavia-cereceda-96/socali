import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/analytics-config")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getAnalyticsConfig",
        summary: "The PostHog project token the phone app reports usage with; null when none is set.",
        // Open on purpose: the token only lets an app send events, and sign-up is reported before anyone is signed in.
        public: true,
        output: z.object({ posthogToken: z.string().nullable() }),
        handler: async () => ({ posthogToken: process.env["POSTHOG_PROJECT_TOKEN"]?.trim() || null }),
      }),
    ),
  },
});
