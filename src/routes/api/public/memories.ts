import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { planHistory } from "@/lib/api-plans.server";
import { apiGet, apiHandlers } from "@/lib/api-route";

const MAX_MEMORIES = 6;
const PHOTOS_EACH = 3;
// Photos are looked for in the most recent past plans only.
const RECENT_PLANS = 80;

export const Route = createFileRoute("/api/public/memories")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listMemories",
        summary:
          "Past plans the caller went to that have photos, most recent first, each with a few of its photos. `today` is the caller's local day.",
        input: z.object({ today: z.iso.date() }),
        output: z.object({
          memories: z.array(
            z.object({
              planId: z.uuid(),
              title: z.string(),
              date: z.string(),
              photoCount: z.number().int(),
              photos: z.array(z.object({ id: z.uuid(), url: z.string() })),
            }),
          ),
        }),
        handler: async ({ input, supabase, userId }) => {
          const { past } = await planHistory(supabase, userId, input.today);
          const recent = past.slice(0, RECENT_PLANS);
          if (recent.length === 0) return { memories: [] };
          const { data: photos, error } = await supabase
            .from("event_photos")
            .select("id, event_id, storage_path, created_at")
            .in(
              "event_id",
              recent.map((p) => p.id),
            )
            .order("created_at", { ascending: false })
            .order("id", { ascending: true })
            .limit(1000);
          if (error) throw error;
          const byPlan = new Map<string, { id: string; storage_path: string }[]>();
          for (const photo of photos ?? []) {
            const list = byPlan.get(photo.event_id) ?? [];
            list.push(photo);
            byPlan.set(photo.event_id, list);
          }
          const chosen = recent.filter((p) => byPlan.has(p.id)).slice(0, MAX_MEMORIES);
          if (chosen.length === 0) return { memories: [] };
          const { data: events, error: eventError } = await supabase
            .from("events")
            .select("id, title")
            .in(
              "id",
              chosen.map((p) => p.id),
            );
          if (eventError) throw eventError;
          const titles = new Map((events ?? []).map((e) => [e.id, e.title]));
          return {
            memories: chosen.map((p) => {
              const list = byPlan.get(p.id) ?? [];
              return {
                planId: p.id,
                title: titles.get(p.id) ?? "A plan",
                date: p.date ?? input.today,
                photoCount: list.length,
                photos: list.slice(0, PHOTOS_EACH).map((photo) => ({
                  id: photo.id,
                  url: supabase.storage.from("event-photos").getPublicUrl(photo.storage_path).data.publicUrl,
                })),
              };
            }),
          };
        },
      }),
    ),
  },
});
