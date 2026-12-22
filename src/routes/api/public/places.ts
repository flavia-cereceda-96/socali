import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { Place, toPlaces } from "@/lib/api-schemas/place";

const MAX_PLACES = 5;
// The languages the free map search answers in; any other gets each place's local name.
const SEARCH_LANGUAGES = ["en", "de", "fr"];

export const Route = createFileRoute("/api/public/places")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "searchPlaces",
        summary:
          "Places matching what the person typed for where a plan is, from OpenStreetMap. An empty list when nothing matches or the map search cannot be reached, so the typed text can still be used as it is.",
        input: z.object({ query: z.string().trim().min(2).max(100), language: z.string().max(5).optional() }),
        output: z.object({ places: z.array(Place) }),
        handler: async ({ input }) => {
          const url = new URL("https://photon.komoot.io/api/");
          url.searchParams.set("q", input.query);
          url.searchParams.set("limit", String(MAX_PLACES + 3));
          if (input.language && SEARCH_LANGUAGES.includes(input.language)) url.searchParams.set("lang", input.language);
          try {
            const response = await fetch(url, { signal: AbortSignal.timeout(4000), headers: { Accept: "application/json" } });
            if (!response.ok) {
              console.error("searchPlaces: map search answered", response.status);
              return { places: [] };
            }
            const body = (await response.json()) as { features?: unknown };
            return { places: toPlaces(body.features, MAX_PLACES) };
          } catch (cause) {
            console.error("searchPlaces: map search unreachable", cause instanceof Error ? cause.message : cause);
            return { places: [] };
          }
        },
      }),
    ),
  },
});
